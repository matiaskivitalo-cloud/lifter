import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  computeNutrientRatios,
  getNutrientStatus,
  parseNutrientsJson,
  sumNutrients,
  todayIsoDate,
} from "@/lib/nutrients";
import { calculateMovingAverage, calculateWeeklyMuscleVolume } from "@/lib/analytics";

export async function GET(req: NextRequest) {
  try {
    const date = req.nextUrl.searchParams.get("date") || todayIsoDate();

    const [
      profile,
      targets,
      mealGroups,
      quickLogs,
      weightLogs,
      healthMetric,
      activeSession,
      templates,
      recentCompletedSessions,
    ] = await Promise.all([
      prisma.userProfile.findUnique({
        where: { id: "default" },
        select: {
          displayName: true,
          calorieGoal: true,
          proteinGoal: true,
          carbsGoal: true,
          fatGoal: true,
          waterGoalMl: true,
          stepGoal: true,
          themeMode: true,
          healthSyncToken: true,
        },
      }),
      prisma.nutrientTarget.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.mealGroup.findMany({
        where: { date },
        orderBy: { sortOrder: "asc" },
        include: { entries: { orderBy: { createdAt: "asc" } } },
      }),
      prisma.quickLogEntry.findMany({
        where: { date },
        orderBy: { createdAt: "desc" },
      }),
      prisma.bodyWeightLog.findMany({
        orderBy: { date: "asc" },
        take: 30,
      }),
      prisma.healthMetricLog.findUnique({ where: { date } }),
      prisma.workoutSession.findFirst({
        where: { status: "active" },
        orderBy: { startedAt: "desc" },
        include: {
          exercises: {
            include: { exercise: true, sets: true },
            orderBy: { sortOrder: "asc" },
          },
        },
      }),
      prisma.workoutTemplate.findMany({
        orderBy: { createdAt: "asc" },
        include: { _count: { select: { exercises: true } } },
      }),
      prisma.workoutSession.findMany({
        where: { status: "completed" },
        orderBy: { completedAt: "desc" },
        take: 40,
        include: {
          exercises: {
            include: {
              exercise: {
                select: { primaryMuscle: true, secondaryMusclesJson: true },
              },
              sets: { select: { isCompleted: true } },
            },
          },
        },
      }),
    ]);

    const entryMaps = mealGroups.flatMap((g) =>
      g.entries.map((e) => parseNutrientsJson(e.nutrientsJson))
    );
    const totals = sumNutrients(entryMaps);

    // Fold quick logs (water, caffeine, creatine, custom supplements) into totals
    for (const q of quickLogs) {
      totals[q.nutrientKey] = (totals[q.nutrientKey] ?? 0) + q.amount;
    }

    const macroGoals = {
      calories: profile?.calorieGoal ?? 2600,
      protein: profile?.proteinGoal ?? 170,
      carbs: profile?.carbsGoal ?? 290,
      fat: profile?.fatGoal ?? 80,
      water: profile?.waterGoalMl ?? 3000,
    };

    const nutrientStatuses = targets.map((t) => {
      const effectiveRdi =
        t.key === "calories"
          ? macroGoals.calories
          : t.key === "protein"
          ? macroGoals.protein
          : t.key === "carbs"
          ? macroGoals.carbs
          : t.key === "fat"
          ? macroGoals.fat
          : t.key === "water"
          ? macroGoals.water
          : t.rdi;
      const amount = totals[t.key] ?? 0;
      const status = getNutrientStatus(amount, effectiveRdi, t.upperLimit);
      const pct = effectiveRdi > 0 ? Math.round((amount / effectiveRdi) * 100) : amount > 0 ? 100 : 0;
      return {
        ...t,
        rdi: effectiveRdi,
        amount,
        pct,
        status,
      };
    });

    const microTargets = nutrientStatuses.filter(
      (n) => (n.category === "vitamin" || n.category === "mineral") && n.rdi > 0
    );
    const rdiCoveragePct =
      microTargets.length > 0
        ? Math.round(
            microTargets.reduce((sum, n) => sum + Math.min(n.pct, 100), 0) /
              microTargets.length
          )
        : 0;

    const ulExceeded = nutrientStatuses.filter((n) => n.status === "ul_exceeded");
    const lowNutrients = nutrientStatuses.filter(
      (n) => n.status === "low" && (n.category === "vitamin" || n.category === "mineral")
    );

    const ratios = computeNutrientRatios(totals);

    // Weight trend (last 14 points with 7-day moving average)
    const weightSeries = calculateMovingAverage(
      weightLogs.map((w) => ({ date: w.date, value: w.weightKg })),
      7
    );
    const latestWeight = weightSeries.length > 0 ? weightSeries[weightSeries.length - 1] : null;
    const weekAgoWeight =
      weightSeries.length >= 2 ? weightSeries[Math.max(0, weightSeries.length - 8)] : null;
    const weightDelta =
      latestWeight && weekAgoWeight
        ? Math.round((latestWeight.avg - weekAgoWeight.avg) * 100) / 100
        : null;

    const weeklyMuscleVolume = calculateWeeklyMuscleVolume(recentCompletedSessions);

    return NextResponse.json({
      date,
      profile,
      totals,
      macroGoals,
      rdiCoveragePct,
      ulExceeded: ulExceeded.map((n) => ({
        key: n.key,
        name: n.name,
        amount: n.amount,
        unit: n.unit,
        upperLimit: n.upperLimit,
      })),
      lowNutrientsCount: lowNutrients.length,
      ratios,
      nutrientStatuses,
      mealGroups: mealGroups.map((g) => ({
        ...g,
        entries: g.entries.map((e) => ({
          ...e,
          nutrients: parseNutrientsJson(e.nutrientsJson),
        })),
      })),
      quickLogs,
      weight: {
        latest: latestWeight,
        delta7d: weightDelta,
        sparkline: weightSeries.slice(-10),
      },
      healthMetric,
      activeSession: activeSession
        ? {
            id: activeSession.id,
            name: activeSession.name,
            startedAt: activeSession.startedAt,
            exerciseCount: activeSession.exercises.length,
            completedSets: activeSession.exercises.reduce(
              (acc, e) => acc + e.sets.filter((s) => s.isCompleted).length,
              0
            ),
            totalSets: activeSession.exercises.reduce((acc, e) => acc + e.sets.length, 0),
          }
        : null,
      nextTemplate: templates[0]
        ? {
            id: templates[0].id,
            name: templates[0].name,
            description: templates[0].description,
            exerciseCount: templates[0]._count.exercises,
          }
        : null,
      weeklyMuscleVolume,
    });
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json({ error: "Failed to load dashboard." }, { status: 500 });
  }
}
