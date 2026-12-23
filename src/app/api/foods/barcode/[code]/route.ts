import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson } from "@/lib/nutrients";
import { lookupOpenFoodFactsBarcode } from "@/lib/food-apis";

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

  // 2. Check Open Food Facts
  const off = await lookupOpenFoodFactsBarcode(barcode);
  if (off) {
    return NextResponse.json({
      found: true,
      source: "off",
      food: off,
    });
  }

  // 3. Not found — caller can offer 1-tap Gemini fallback or label scan
  return NextResponse.json({
    found: false,
    barcode,
    message: "Barcode not found locally or in Open Food Facts. Try Gemini lookup or label photo scan.",
  });
}
