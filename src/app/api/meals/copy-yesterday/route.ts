import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureDefaultMealGroups } from "@/lib/meals";
import { shiftIsoDate } from "@/lib/nutrients";

const schema = z.object({
  date: z.string(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid date required." }, { status: 400 });
    }
    const targetDate = parsed.data.date;
    const yesterday = shiftIsoDate(targetDate, -1);

    const prevGroups = await prisma.mealGroup.findMany({
      where: { date: yesterday },
      orderBy: { sortOrder: "asc" },
      include: { entries: { orderBy: { createdAt: "asc" } } },
    });

    const nonEmptyPrevGroups = prevGroups.filter((pg) => pg.entries.length > 0);
    if (nonEmptyPrevGroups.length === 0) {
      return NextResponse.json(
        {
          copiedGroups: 0,
          copiedEntries: 0,
          message: `No logged foods found for ${yesterday}.`,
        },
        { status: 200 }
      );
    }

    await ensureDefaultMealGroups(targetDate);
    const targetGroups = await prisma.mealGroup.findMany({
      where: { date: targetDate },
      orderBy: { sortOrder: "asc" },
    });

    const targetByName = new Map(
      targetGroups.map((g) => [g.name.trim().toLowerCase(), g])
    );
    let nextSortOrder =
      targetGroups.length > 0
        ? Math.max(...targetGroups.map((g) => g.sortOrder)) + 1
        : 0;
    const allNewEntries: Array<{
      mealGroupId: string;
      date: string;
      foodItemId: string | null;
      customName: string;
      grams: number;
      nutrientsJson: string;
    }> = [];

    for (const pg of nonEmptyPrevGroups) {
      const key = pg.name.trim().toLowerCase();
      let destGroup = targetByName.get(key);
      if (!destGroup) {
        destGroup = await prisma.mealGroup.create({
          data: {
            date: targetDate,
            name: pg.name,
            sortOrder: nextSortOrder++,
          },
        });
        targetByName.set(key, destGroup);
      }
      for (const e of pg.entries) {
        allNewEntries.push({
          mealGroupId: destGroup.id,
          date: targetDate,
          foodItemId: e.foodItemId,
          customName: e.customName,
          grams: e.grams,
          nutrientsJson: e.nutrientsJson,
        });
      }
    }

    if (allNewEntries.length > 0) {
      await prisma.foodLogEntry.createMany({ data: allNewEntries });
    }
    const copiedEntries = allNewEntries.length;

    return NextResponse.json({
      copiedGroups: nonEmptyPrevGroups.length,
      copiedEntries,
      fromDate: yesterday,
    });
  } catch (err) {
    console.error("Copy yesterday error:", err);
    return NextResponse.json({ error: "Failed to copy yesterday's meals." }, { status: 500 });
  }
}
