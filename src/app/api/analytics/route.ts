import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson, shiftIsoDate, todayIsoDate } from "@/lib/nutrients";
import {
  calculateAdaptiveTDEE,
  calculateEstimated1RM,
  calculateMovingAverage,
  calculateWeeklyMuscleVolume,
  getIsoWeekStart,
  resolveGoalForDate,
} from "@/lib/analytics";

export async function GET(req: NextRequest) {
  try {
    const rangeParam = Number(req.nextUrl.searchParams.get("range") || "90");
    const rangeDays = [30, 90, 365].includes(rangeParam) ? rangeParam : 90;
    const exerciseIdParam = req.nextUrl.searchParams.get("exerciseId") || "";

    const today = todayIsoDate();
    const startDate = shiftIsoDate(today, -rangeDays);
    const rangeStartDate = new Date(`${startDate}T00:00:00.000Z`);
    const weekStartDate = getIsoWeekStart();
    const minSessionDate = rangeStartDate < weekStartDate ? rangeStartDate : weekStartDate;

    const [
      profile,
      goalHistory,
      weightLogs,
      foodEntries,
      quickLogs,
      customTargets,
      healthMetrics,
      exercises,
      completedSessions,
      loggedExerciseRows,
    ] = await Promise.all([
        prisma.userProfile.findUnique({
          where: { id: "default" },
          select: {
            calorieGoal: true,
            proteinGoal: true,
            carbsGoal: true,
            fatGoal: true,
            waterGoalMl: true,
            stepGoal: true,
          },
        }),
        prisma.goalHistory.findMany({
          orderBy: { effectiveDate: "asc" },
        }),
        prisma.bodyWeightLog.findMany({
          where: { date: { gte: startDate } },
          orderBy: { date: "asc" },
        }),
        prisma.foodLogEntry.findMany({
          where: { date: { gte: startDate } },
          select: { date: true, nutrientsJson: true },
        }),
        prisma.quickLogEntry.findMany({
          where: { date: { gte: startDate } },
          select: { date: true, nutrientKey: true, amount: true },
        }),
        prisma.nutrientTarget.findMany({
          where: { category: "custom" },
          select: { key: true, nutrientsJson: true },
        }),
        prisma.healthMetricLog.findMany({
          where: { date: { gte: startDate } },
          orderBy: { date: "asc" },
        }),
        prisma.exercise.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, primaryMuscle: true },
        }),
        prisma.workoutSession.findMany({
          where: { status: "completed", completedAt: { gte: minSessionDate } },
          orderBy: { completedAt: "asc" },
          include: {
            exercises: {
              include: {
                exercise: {
                  select: { id: true, name: true, primaryMuscle: true, secondaryMusclesJson: true },
                },
                sets: {
                  where: { isCompleted: true },
                  select: { weightKg: true, reps: true, isCompleted: true },
                },
              },
            },
          },
        }),
        prisma.workoutSessionExercise.findMany({
          where: {
            session: { status: "completed" },
            sets: { some: { isCompleted: true, weightKg: { gt: 0 } } },
          },
          distinct: ["exerciseId"],
          select: { exerciseId: true },
        }),
      ]);

    // 1. Weight + 7-day moving average
    const weightSeries = calculateMovingAverage(
      weightLogs.map((w) => ({ date: w.date, value: w.weightKg })),
      7
    );

    // 2. Daily Calories & Macros
    const byDate = new Map<
      string,
      { calories: number; protein: number; carbs: number; fat: number }
    >();
    for (const e of foodEntries) {
      const n = parseNutrientsJson(e.nutrientsJson);
      const curr = byDate.get(e.date) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
      curr.calories += n.calories ?? 0;
      curr.protein += n.protein ?? 0;
      curr.carbs += n.carbs ?? 0;
      curr.fat += n.fat ?? 0;
      byDate.set(e.date, curr);
    }

    // Fold macro contributions from custom supplements logged via QuickLogEntry
    const customContribByKey = new Map<string, Record<string, number>>();
    for (const t of customTargets) {
      customContribByKey.set(t.key, parseNutrientsJson(t.nutrientsJson));
    }
    for (const q of quickLogs) {
      const contrib = customContribByKey.get(q.nutrientKey);
      if (!contrib) continue;
      const cal = (contrib.calories ?? 0) * q.amount;
      const pro = (contrib.protein ?? 0) * q.amount;
      const carb = (contrib.carbs ?? 0) * q.amount;
      const fat = (contrib.fat ?? 0) * q.amount;
      if (cal <= 0 && pro <= 0 && carb <= 0 && fat <= 0) continue;
      const curr = byDate.get(q.date) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
      curr.calories += cal;
      curr.protein += pro;
      curr.carbs += carb;
      curr.fat += fat;
      byDate.set(q.date, curr);
    }

    const fallbackGoal = {
      effectiveDate: "1970-01-01",
      calorieGoal: profile?.calorieGoal ?? 2600,
      proteinGoal: profile?.proteinGoal ?? 170,
      carbsGoal: profile?.carbsGoal ?? 290,
      fatGoal: profile?.fatGoal ?? 80,
      waterGoalMl: profile?.waterGoalMl ?? 3000,
      stepGoal: profile?.stepGoal ?? 10000,
    };

    const calorieSeries = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, m]) => ({
        date,
        calories: Math.round(m.calories),
        protein: Math.round(m.protein),
        carbs: Math.round(m.carbs),
        fat: Math.round(m.fat),
        goal: Math.round(resolveGoalForDate(date, goalHistory, fallbackGoal).calorieGoal),
      }));

    const healthMetricsWithGoals = healthMetrics.map((h) => ({
      ...h,
      stepGoal: resolveGoalForDate(h.date, goalHistory, fallbackGoal).stepGoal,
    }));

    // 3. Adaptive TDEE & Apple Health burn comparison
    const adaptiveTdee = calculateAdaptiveTDEE(
      weightLogs.map((w) => ({ date: w.date, value: w.weightKg })),
      calorieSeries.map((c) => ({ date: c.date, value: c.calories }))
    );

    const healthWithBurn = healthMetrics.filter((h) => (h.totalKcal ?? 0) > 0);
    const avgWatchBurn =
      healthWithBurn.length > 0
        ? Math.round(
            healthWithBurn.reduce((sum, h) => sum + (h.totalKcal ?? 0), 0) /
              healthWithBurn.length
          )
        : null;

    // 4. Strength progression for selected exercise (or first logged exercise)
    const loggedExerciseIds = new Set<string>(loggedExerciseRows.map((r) => r.exerciseId));

    const selectedExerciseId =
      exerciseIdParam ||
      exercises.find((e) => loggedExerciseIds.has(e.id))?.id ||
      exercises[0]?.id ||
      "";

    const strengthSeries: Array<{
      date: string;
      est1rm: number;
      heaviestKg: number;
      totalVolumeKg: number;
    }> = [];

    for (const s of completedSessions) {
      if (!s.completedAt) continue;
      const dateStr = s.completedAt.toISOString().slice(0, 10);
      if (dateStr < startDate) continue;

      let best1rm = 0;
      let heaviest = 0;
      let volume = 0;
      let found = false;

      for (const se of s.exercises) {
        if (se.exerciseId !== selectedExerciseId) continue;
        for (const st of se.sets) {
          if (!st.isCompleted || st.reps <= 0) continue;
          found = true;
          const e1rm = calculateEstimated1RM(st.weightKg, st.reps);
          if (e1rm > best1rm) best1rm = e1rm;
          if (st.weightKg > heaviest) heaviest = st.weightKg;
          volume += st.weightKg * st.reps;
        }
      }
      if (found) {
        strengthSeries.push({
          date: dateStr,
          est1rm: Math.round(best1rm * 10) / 10,
          heaviestKg: heaviest,
          totalVolumeKg: Math.round(volume),
        });
      }
    }

    // 5. Weekly Muscle Volume (current ISO week)
    const weeklyMuscleVolume = calculateWeeklyMuscleVolume(completedSessions);

    return NextResponse.json({
      rangeDays,
      calorieGoal: profile?.calorieGoal ?? 2600,
      stepGoal: profile?.stepGoal ?? 10000,
      macroGoals: {
        protein: profile?.proteinGoal ?? 170,
        carbs: profile?.carbsGoal ?? 290,
        fat: profile?.fatGoal ?? 80,
      },
      weightSeries,
      calorieSeries,
      healthMetrics: healthMetricsWithGoals,
      adaptiveTdee,
      avgWatchBurn,
      exercises,
      loggedExerciseIds: [...loggedExerciseIds],
      selectedExerciseId,
      strengthSeries,
      weeklyMuscleVolume,
    });
  } catch (err) {
    console.error("Analytics API error:", err);
    return NextResponse.json({ error: "Failed to load analytics." }, { status: 500 });
  }
}
