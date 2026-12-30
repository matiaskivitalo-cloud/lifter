import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson, roundNutrient, scaleNutrients, todayIsoDate } from "@/lib/nutrients";
import { ensureDefaultMealGroups } from "@/lib/meals";

const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create_group"),
    date: z.string(),
    name: z.string().min(1).max(60),
  }),
  z.object({
    type: z.literal("log_food"),
    mealGroupId: z.string().min(1),
    date: z.string(),
    foodItemId: z.string().optional().nullable(),
    customName: z.string().min(1).max(160),
    grams: z.number().positive().max(10000),
    nutrientsPer100g: z.record(z.string(), z.number().min(0)).optional(),
  }),
]);

const patchSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("rename_group"),
    id: z.string().min(1),
    name: z.string().min(1).max(60),
  }),
  z.object({
    type: z.literal("reorder_groups"),
    orderedIds: z.array(z.string().min(1)),
  }),
  z.object({
    type: z.literal("update_entry"),
    id: z.string().min(1),
    grams: z.number().positive().max(10000),
  }),
]);

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") || todayIsoDate();
  let groups = await prisma.mealGroup.findMany({
    where: { date },
    orderBy: { sortOrder: "asc" },
    include: { entries: { orderBy: { createdAt: "asc" } } },
  });
  if (groups.length === 0) {
    await ensureDefaultMealGroups(date);
    groups = await prisma.mealGroup.findMany({
      where: { date },
      orderBy: { sortOrder: "asc" },
      include: { entries: { orderBy: { createdAt: "asc" } } },
    });
  }
  return NextResponse.json({
    date,
    groups: groups.map((g) => ({
      ...g,
      entries: g.entries.map((e) => ({
        ...e,
        nutrients: parseNutrientsJson(e.nutrientsJson),
      })),
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.type === "create_group") {
      const count = await prisma.mealGroup.count({ where: { date: parsed.data.date } });
      const group = await prisma.mealGroup.create({
        data: {
          date: parsed.data.date,
          name: parsed.data.name.trim(),
          sortOrder: count,
        },
        include: { entries: true },
      });
      return NextResponse.json({ group }, { status: 201 });
    }

    // log_food
    const { mealGroupId, date, foodItemId, customName, grams, nutrientsPer100g } = parsed.data;
    let basePer100 = nutrientsPer100g ?? {};
    if (foodItemId) {
      const food = await prisma.foodItem.findUnique({ where: { id: foodItemId } });
      if (food) {
        basePer100 = parseNutrientsJson(food.nutrientsJson);
      }
    }
    const scaled = scaleNutrients(basePer100, grams);
    const entry = await prisma.foodLogEntry.create({
      data: {
        mealGroupId,
        date,
        foodItemId: foodItemId || null,
        customName: customName.trim(),
        grams,
        nutrientsJson: JSON.stringify(scaled),
      },
    });
    return NextResponse.json(
      { entry: { ...entry, nutrients: scaled } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Meals POST error:", err);
    return NextResponse.json({ error: "Failed to save meal action." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.type === "rename_group") {
      const group = await prisma.mealGroup.update({
        where: { id: parsed.data.id },
        data: { name: parsed.data.name.trim() },
      });
      return NextResponse.json({ group });
    }

    if (parsed.data.type === "reorder_groups") {
      await prisma.$transaction(
        parsed.data.orderedIds.map((id, idx) =>
          prisma.mealGroup.update({ where: { id }, data: { sortOrder: idx } })
        )
      );
      return NextResponse.json({ ok: true });
    }

    // update_entry grams and rescale nutrients
    const existing = await prisma.foodLogEntry.findUnique({
      where: { id: parsed.data.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }
    const prevNutrients = parseNutrientsJson(existing.nutrientsJson);
    const ratio = existing.grams > 0 ? parsed.data.grams / existing.grams : 1;
    const rescaled: Record<string, number> = {};
    for (const [k, v] of Object.entries(prevNutrients)) {
      rescaled[k] = roundNutrient(v * ratio);
    }
    const entry = await prisma.foodLogEntry.update({
      where: { id: parsed.data.id },
      data: {
        grams: parsed.data.grams,
        nutrientsJson: JSON.stringify(rescaled),
      },
    });
    return NextResponse.json({ entry: { ...entry, nutrients: rescaled } });
  } catch (err) {
    console.error("Meals PATCH error:", err);
    return NextResponse.json({ error: "Failed to update meal." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("type");
  const id = req.nextUrl.searchParams.get("id");
  if (!id || !kind) {
    return NextResponse.json({ error: "Missing type or id." }, { status: 400 });
  }
  if (kind === "group") {
    await prisma.mealGroup.delete({ where: { id } });
  } else if (kind === "entry") {
    await prisma.foodLogEntry.delete({ where: { id } });
  } else {
    return NextResponse.json({ error: "Invalid type." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
