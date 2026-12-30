import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson } from "@/lib/nutrients";

export async function GET(req: NextRequest) {
  const format = req.nextUrl.searchParams.get("format") || "json";

  if (format === "csv") {
    const [mealGroups, weightLogs, healthMetrics] = await Promise.all([
      prisma.mealGroup.findMany({
        orderBy: [{ date: "desc" }, { sortOrder: "asc" }],
        include: { entries: true },
      }),
      prisma.bodyWeightLog.findMany({ orderBy: { date: "asc" } }),
      prisma.healthMetricLog.findMany({ orderBy: { date: "asc" } }),
    ]);

    const rows = [
      ["date", "type", "name", "grams", "calories", "protein", "carbs", "fat", "weightKg", "steps", "activeKcal"].join(","),
    ];
    for (const g of mealGroups) {
      for (const e of g.entries) {
        const n = parseNutrientsJson(e.nutrientsJson);
        rows.push(
          [
            g.date,
            "food",
            `"${e.customName.replace(/"/g, '""')}"`,
            e.grams,
            n.calories ?? 0,
            n.protein ?? 0,
            n.carbs ?? 0,
            n.fat ?? 0,
            "",
            "",
            "",
          ].join(",")
        );
      }
    }
    for (const w of weightLogs) {
      rows.push([w.date, "weight", "", "", "", "", "", "", w.weightKg, "", ""].join(","));
    }
    for (const h of healthMetrics) {
      rows.push(
        [h.date, "health", "", "", "", "", "", "", "", h.steps ?? "", h.activeKcal ?? ""].join(",")
      );
    }
    return new NextResponse(rows.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="lifter-export.csv"',
      },
    });
  }

  const [
    profile,
    nutrientTargets,
    foods,
    mealGroups,
    quickLogs,
    weightLogs,
    healthMetrics,
    exercises,
    templates,
    sessions,
  ] = await Promise.all([
    prisma.userProfile.findUnique({
      where: { id: "default" },
      select: {
        displayName: true,
        sex: true,
        age: true,
        heightCm: true,
        calorieGoal: true,
        proteinGoal: true,
        carbsGoal: true,
        fatGoal: true,
        waterGoalMl: true,
        stepGoal: true,
      },
    }),
    prisma.nutrientTarget.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.foodItem.findMany({ orderBy: { name: "asc" } }),
    prisma.mealGroup.findMany({
      orderBy: [{ date: "desc" }, { sortOrder: "asc" }],
      include: { entries: true },
    }),
    prisma.quickLogEntry.findMany({ orderBy: { date: "desc" } }),
    prisma.bodyWeightLog.findMany({ orderBy: { date: "asc" } }),
    prisma.healthMetricLog.findMany({ orderBy: { date: "asc" } }),
    prisma.exercise.findMany({ orderBy: { name: "asc" } }),
    prisma.workoutTemplate.findMany({ include: { exercises: true } }),
    prisma.workoutSession.findMany({
      orderBy: { startedAt: "desc" },
      include: {
        exercises: {
          include: { exercise: { select: { name: true } }, sets: true },
        },
      },
    }),
  ]);

  return new NextResponse(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile,
        nutrientTargets,
        foods,
        mealGroups,
        quickLogs,
        weightLogs,
        healthMetrics,
        exercises,
        templates,
        sessions,
      },
      null,
      2
    ),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="lifter-export.json"',
      },
    }
  );
}
