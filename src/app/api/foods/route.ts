import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizeSearchText, parseNutrientsJson } from "@/lib/nutrients";
import { searchNordicFoods, searchOpenFoodFacts } from "@/lib/food-apis";

const createFoodSchema = z.object({
  name: z.string().min(1).max(160),
  brand: z.string().max(120).optional().nullable(),
  barcode: z.string().max(64).optional().nullable(),
  source: z.enum(["seed", "off", "nordic", "skaupat", "usda", "gemini", "custom"]).optional(),
  servingSizeG: z.number().positive().max(5000).optional(),
  servingLabel: z.string().max(80).optional(),
  nutrientsPer100g: z.record(z.string(), z.number().min(0)),
  isFavorite: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  const qNorm = normalizeSearchText(q);
  const includeExternal = req.nextUrl.searchParams.get("external") === "true";

  const allLocalRows = await prisma.foodItem.findMany({
    orderBy: [{ isFavorite: "desc" }, { name: "asc" }],
    take: qNorm ? 1000 : 300,
  });

  const localRows = qNorm
    ? allLocalRows
        .filter((f) => {
          const hay = normalizeSearchText(`${f.name} ${f.brand ?? ""} ${f.barcode ?? ""}`);
          return hay.includes(qNorm);
        })
        .slice(0, 60)
    : allLocalRows;

  const local = localRows.map((f) => ({
    ...f,
    nutrientsPer100g: parseNutrientsJson(f.nutrientsJson),
  }));

  if (!includeExternal || !q || q.length < 2) {
    return NextResponse.json({ local, external: [] });
  }

  const [nordic, off] = await Promise.all([
    searchNordicFoods(q, 6),
    searchOpenFoodFacts(q, 6),
  ]);

  return NextResponse.json({
    local,
    external: [...nordic, ...off],
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createFoodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const barcode = d.barcode && d.barcode.trim() !== "" ? d.barcode.trim() : null;

    if (barcode) {
      const existing = await prisma.foodItem.findUnique({ where: { barcode } });
      if (existing) {
        return NextResponse.json({
          food: {
            ...existing,
            nutrientsPer100g: parseNutrientsJson(existing.nutrientsJson),
          },
          alreadyExisted: true,
        });
      }
    }

    const food = await prisma.foodItem.create({
      data: {
        name: d.name.trim(),
        brand: d.brand?.trim() || null,
        barcode,
        source: d.source ?? "custom",
        servingSizeG: d.servingSizeG ?? 100,
        servingLabel: d.servingLabel?.trim() || "100g",
        nutrientsJson: JSON.stringify(d.nutrientsPer100g),
        isFavorite: d.isFavorite ?? false,
      },
    });

    return NextResponse.json(
      {
        food: {
          ...food,
          nutrientsPer100g: parseNutrientsJson(food.nutrientsJson),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Foods POST error:", err);
    return NextResponse.json({ error: "Failed to save food item." }, { status: 500 });
  }
}
