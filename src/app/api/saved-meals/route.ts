import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson, scaleNutrients, sumNutrients } from "@/lib/nutrients";

const createSchema = z.object({
  type: z.literal("create").optional(),
  name: z.string().min(1).max(100),
  notes: z.string().max(400).optional(),
  items: z
    .array(
      z.object({
        foodItemId: z.string().min(1),
        grams: z.number().positive(),
      })
    )
    .min(1),
});

const logSchema = z.object({
  type: z.literal("log"),
  savedMealId: z.string().min(1),
  mealGroupId: z.string().min(1),
  date: z.string(),
});

export async function GET() {
  const meals = await prisma.savedMeal.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      items: {
        include: { foodItem: true },
      },
    },
  });

  const enriched = meals.map((m) => {
    const itemNutrients = m.items.map((it) =>
      scaleNutrients(parseNutrientsJson(it.foodItem.nutrientsJson), it.grams)
    );
    return {
      ...m,
      totals: sumNutrients(itemNutrients),
    };
  });

  return NextResponse.json({ savedMeals: enriched });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body?.type === "log") {
      const parsed = logSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
      }
      const meal = await prisma.savedMeal.findUnique({
        where: { id: parsed.data.savedMealId },
        include: { items: { include: { foodItem: true } } },
      });
      if (!meal) {
        return NextResponse.json({ error: "Saved meal not found." }, { status: 404 });
      }
      const totalGrams = meal.items.reduce((s, it) => s + it.grams, 0);
      const totals = sumNutrients(
        meal.items.map((it) =>
          scaleNutrients(parseNutrientsJson(it.foodItem.nutrientsJson), it.grams)
        )
      );
      const entry = await prisma.foodLogEntry.create({
        data: {
          mealGroupId: parsed.data.mealGroupId,
          date: parsed.data.date,
          customName: meal.name,
          grams: totalGrams,
          nutrientsJson: JSON.stringify(totals),
        },
      });
      return NextResponse.json({ entry: { ...entry, nutrients: totals } }, { status: 201 });
    }

    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const savedMeal = await prisma.savedMeal.create({
      data: {
        name: parsed.data.name.trim(),
        notes: parsed.data.notes?.trim() || null,
        items: {
          create: parsed.data.items.map((it) => ({
            foodItemId: it.foodItemId,
            grams: it.grams,
          })),
        },
      },
      include: { items: { include: { foodItem: true } } },
    });

    return NextResponse.json({ savedMeal }, { status: 201 });
  } catch (err) {
    console.error("SavedMeals POST error:", err);
    return NextResponse.json({ error: "Failed to process saved meal." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  await prisma.savedMeal.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
