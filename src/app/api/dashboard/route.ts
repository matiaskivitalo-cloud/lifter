import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  applyQuickLogTotals,
  computeNutrientRatios,
  getNutrientStatus,
  parseNutrientsJson,
  roundNutrient,
  sumNutrients,
  todayIsoDate,
} from "@/lib/nutrients";
import {
  calculateMovingAverage,
  calculateTrackingStreak,
  calculateWeeklyMuscleVolume,
  resolveGoalForDate,
} from "@/lib/analytics";
import { ensureDefaultMealGroups } from "@/lib/meals";

export async function GET(req: NextRequest) {
  try {
    const date = req.nextUrl.searchParams.get("date") || todayIsoDate();
    await ensureDefaultMealGroups(date);

    const [
      profile,
      goalHistory,
      targets,
      mealGroups,
      quickLogs,
      weightLogs,
      healthMetric,
      activeSession,
      templates,
      recentCompletedSessions,
      foodDates,
      quickLogDates,
      allWeightDates,
      allCompletedWorkoutDates,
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
      prisma.goalHistory.findMany({ orderBy: { effectiveDate: "asc" } }),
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
        where: { date: { lte: date } },
        orderBy: { date: "desc" },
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
      prisma.foodLogEntry.findMany({ distinct: ["date"], select: { date: true } }),
      prisma.quickLogEntry.findMany({ distinct: ["date"], select: { date: true } }),
      prisma.bodyWeightLog.findMany({ select: { date: true } }),
      prisma.workoutSession.findMany({
        where: { status: "completed", completedAt: { not: null } },
        select: { completedAt: true },
      }),
    ]);

    const trackedDateSet = new Set<string>();
    for (const r of foodDates) trackedDateSet.add(r.date);
    for (const r of quickLogDates) trackedDateSet.add(r.date);
    for (const r of allWeightDates) trackedDateSet.add(r.date);
    for (const r of allCompletedWorkoutDates) {
      if (r.completedAt) trackedDateSet.add(r.completedAt.toISOString().slice(0, 10));
    }
    const streak = calculateTrackingStreak(trackedDateSet, todayIsoDate());

    const entryMaps = mealGroups.flatMap((g) =>
      g.entries.map((e) => parseNutrientsJson(e.nutrientsJson))
    );
    const foodTotals = sumNutrients(entryMaps);
    const foodWaterMl = Math.round(foodTotals.water ?? 0);

    const targetNutrientsByKey: Record<string, Record<string, number>> = {};
    for (const t of targets) {
      targetNutrientsByKey[t.key] = parseNutrientsJson(t.nutrientsJson);
    }

    // Fold quick logs (water, caffeine, creatine, custom supplements + their micronutrient payloads) into totals
    const { totals, loggedWaterMl } = applyQuickLogTotals(
      foodTotals,
      quickLogs,
      targetNutrientsByKey
    );

    const fallbackGoal = {
      effectiveDate: "1970-01-01",
      calorieGoal: profile?.calorieGoal ?? 2600,
      proteinGoal: profile?.proteinGoal ?? 170,
      carbsGoal: profile?.carbsGoal ?? 290,
      fatGoal: profile?.fatGoal ?? 80,
      waterGoalMl: profile?.waterGoalMl ?? 3000,
      stepGoal: profile?.stepGoal ?? 10000,
    };
    const dateGoal = resolveGoalForDate(date, goalHistory, fallbackGoal);

    const macroGoals = {
      calories: dateGoal.calorieGoal,
      protein: dateGoal.proteinGoal,
      carbs: dateGoal.carbsGoal,
      fat: dateGoal.fatGoal,
      water: dateGoal.waterGoalMl,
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
      const amount = roundNutrient(totals[t.key] ?? 0);
      const status = getNutrientStatus(amount, effectiveRdi, t.upperLimit, t.key);
      const pct = effectiveRdi > 0 ? Math.round((amount / effectiveRdi) * 100) : amount > 0 ? 100 : 0;
      const ulExcess =
        t.upperLimit !== null && amount > t.upperLimit
          ? roundNutrient(amount - t.upperLimit)
          : 0;
      return {
        ...t,
        nutrients: targetNutrientsByKey[t.key] || {},
        rdi: effectiveRdi,
        amount,
        pct,
        status,
        ulExcess,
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

    // Weight trend (last 30 points up to selected date, ascending, with 7-day moving average)
    const weightSeries = calculateMovingAverage(
      [...weightLogs].reverse().map((w) => ({ date: w.date, value: w.weightKg })),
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

    // Rotate next template after the most recently completed template workout
    const lastCompleted = recentCompletedSessions[0] ?? null;
    const completedToday = Boolean(
      lastCompleted?.completedAt &&
        lastCompleted.completedAt.toISOString().slice(0, 10) === date
    );
    let nextTemplateRow = templates[0] ?? null;
    if (templates.length > 0 && lastCompleted?.templateId) {
      const idx = templates.findIndex((t) => t.id === lastCompleted.templateId);
      if (idx >= 0) {
        nextTemplateRow = templates[(idx + 1) % templates.length];
      }
    }

    return NextResponse.json({
      date,
      profile: profile ? { ...profile, stepGoal: dateGoal.stepGoal } : null,
      totals,
      hydration: {
        loggedWaterMl,
        foodWaterMl,
        totalWaterMl: Math.round(totals.water ?? 0),
      },
      macroGoals,
      rdiCoveragePct,
      ulExceeded: ulExceeded.map((n) => ({
        key: n.key,
        name: n.name,
        amount: n.amount,
        unit: n.unit,
        upperLimit: n.upperLimit,
        ulExcess: n.ulExcess,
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
      completedToday,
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
      nextTemplate: nextTemplateRow
        ? {
            id: nextTemplateRow.id,
            name: nextTemplateRow.name,
            description: nextTemplateRow.description,
            exerciseCount: nextTemplateRow._count.exercises,
          }
        : null,
      weeklyMuscleVolume,
      streak: {
        ...streak,
        trackedDates: [...trackedDateSet].sort(),
      },
    });
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json({ error: "Failed to load dashboard." }, { status: 500 });
  }
}
