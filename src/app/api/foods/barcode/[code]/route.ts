import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson } from "@/lib/nutrients";
import { lookupOpenFoodFactsBarcodeDetailed } from "@/lib/food-apis";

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

  // 2. Check Open Food Facts (with retry & explicit rate-limit/error reporting)
  const offResult = await lookupOpenFoodFactsBarcodeDetailed(barcode);
  if (offResult.status === "found") {
    return NextResponse.json({
      found: true,
      source: "off",
      food: offResult.food,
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
    message: "Barcode not found locally or in Open Food Facts. Try Gemini lookup or label photo scan.",
  });
}
