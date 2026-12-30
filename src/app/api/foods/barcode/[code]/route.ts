import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson } from "@/lib/nutrients";
import {
  lookupOpenFoodFactsBarcodeDetailed,
  lookupSKaupatBarcode,
} from "@/lib/food-apis";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const barcode = (code || "").trim();
  if (!barcode) {
    return NextResponse.json({ found: false, barcode: "" }, { status: 400 });
  }

  // 1. Check local DB first
  const local = await prisma.foodItem.findUnique({ where: { barcode } });
  if (local) {
    return NextResponse.json({
      found: true,
      source: "local",
      food: {
        ...local,
        nutrientsPer100g: parseNutrientsJson(local.nutrientsJson),
      },
    });
  }

  // 2. Check S-Kaupat (Finland) and Open Food Facts in parallel
  const [skaupat, offResult] = await Promise.all([
    lookupSKaupatBarcode(barcode),
    lookupOpenFoodFactsBarcodeDetailed(barcode),
  ]);

  if (skaupat && !skaupat.hasEmptyNutriments) {
    const mergedNutrients = { ...skaupat.nutrientsPer100g };
    let servingSizeG = skaupat.servingSizeG;
    let servingLabel = skaupat.servingLabel;

    if (offResult.status === "found") {
      for (const [k, v] of Object.entries(offResult.food.nutrientsPer100g)) {
        if (mergedNutrients[k] === undefined && v !== undefined) {
          mergedNutrients[k] = v;
        }
      }
      if (
        skaupat.servingSizeG === 100 &&
        offResult.food.servingSizeG > 0 &&
        offResult.food.servingSizeG !== 100
      ) {
        servingSizeG = offResult.food.servingSizeG;
        servingLabel = offResult.food.servingLabel;
      }
    }

    return NextResponse.json({
      found: true,
      source: "skaupat",
      food: {
        ...skaupat,
        servingSizeG,
        servingLabel,
        nutrientsPer100g: mergedNutrients,
        hasEmptyNutriments: Object.keys(mergedNutrients).length === 0,
      },
    });
  }

  if (offResult.status === "found") {
    return NextResponse.json({
      found: true,
      source: "off",
      food: offResult.food,
    });
  }

  if (skaupat) {
    return NextResponse.json({
      found: true,
      source: "skaupat",
      food: skaupat,
    });
  }

  if (offResult.status === "rate_limited") {
    return NextResponse.json(
      {
        found: false,
        rateLimited: true,
        barcode,
        message: "Open Food Facts is temporarily busy — wait a few seconds and try scanning again.",
      },
      { status: 429 }
    );
  }
  if (offResult.status === "upstream_error") {
    return NextResponse.json(
      {
        found: false,
        upstreamError: true,
        barcode,
        message: "Food database is temporarily unreachable — try again or use AI Label Photo.",
      },
      { status: 503 }
    );
  }

  // 3. Not found — caller can offer 1-tap Gemini fallback or label scan
  return NextResponse.json({
    found: false,
    barcode,
    message:
      "Barcode not found locally, in S-Kaupat, or in Open Food Facts. Try Gemini lookup or label photo scan.",
  });
}
