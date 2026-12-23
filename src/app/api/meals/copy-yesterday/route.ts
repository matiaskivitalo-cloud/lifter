import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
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

    if (prevGroups.length === 0) {
      return NextResponse.json(
        { copied: 0, message: `No meal groups found for ${yesterday}.` },
        { status: 200 }
      );
    }

    const existingCount = await prisma.mealGroup.count({ where: { date: targetDate } });
    let copiedEntries = 0;

    for (let i = 0; i < prevGroups.length; i++) {
      const pg = prevGroups[i];
      const newGroup = await prisma.mealGroup.create({
        data: {
          date: targetDate,
          name: pg.name,
          sortOrder: existingCount + i,
        },
      });
      if (pg.entries.length > 0) {
        await prisma.foodLogEntry.createMany({
          data: pg.entries.map((e) => ({
            mealGroupId: newGroup.id,
            date: targetDate,
            foodItemId: e.foodItemId,
            customName: e.customName,
            grams: e.grams,
            nutrientsJson: e.nutrientsJson,
          })),
        });
        copiedEntries += pg.entries.length;
      }
    }

    return NextResponse.json({
      copiedGroups: prevGroups.length,
      copiedEntries,
      fromDate: yesterday,
    });
  } catch (err) {
    console.error("Copy yesterday error:", err);
    return NextResponse.json({ error: "Failed to copy yesterday's meals." }, { status: 500 });
  }
}
