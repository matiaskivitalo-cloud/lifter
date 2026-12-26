import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseNutrientsJson, shiftIsoDate, todayIsoDate } from "@/lib/nutrients";
import {
  calculateAdaptiveTDEE,
  calculateEstimated1RM,
  calculateMovingAverage,
  calculateWeeklyMuscleVolume,
} from "@/lib/analytics";

export async function GET(req: NextRequest) {
  try {
    const rangeParam = Number(req.nextUrl.searchParams.get("range") || "90");
    const rangeDays = [30, 90, 365].includes(rangeParam) ? rangeParam : 90;
    const exerciseIdParam = req.nextUrl.searchParams.get("exerciseId") || "";

    const today = todayIsoDate();
    const startDate = shiftIsoDate(today, -rangeDays);

    const [profile, weightLogs, foodEntries, healthMetrics, exercises, completedSessions] =
      await Promise.all([
        prisma.userProfile.findUnique({
          where: { id: "default" },
          select: {
            calorieGoal: true,
            proteinGoal: true,
            carbsGoal: true,
            fatGoal: true,
            stepGoal: true,
          },
        }),
        prisma.bodyWeightLog.findMany({
          where: { date: { gte: startDate } },
          orderBy: { date: "asc" },
        }),
        prisma.foodLogEntry.findMany({
          where: { date: { gte: startDate } },
          select: { date: true, nutrientsJson: true },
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
          where: { status: "completed" },
          orderBy: { completedAt: "asc" },
          include: {
            exercises: {
              include: {
                exercise: {
                  select: { id: true, name: true, primaryMuscle: true, secondaryMusclesJson: true },
                },
                sets: { orderBy: { setNumber: "asc" } },
              },
            },
          },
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

    const calorieSeries = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, m]) => ({
        date,
        calories: Math.round(m.calories),
        protein: Math.round(m.protein),
        carbs: Math.round(m.carbs),
        fat: Math.round(m.fat),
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
    const loggedExerciseIds = new Set<string>();
    for (const s of completedSessions) {
      for (const se of s.exercises) {
        if (se.sets.some((st) => st.isCompleted && st.weightKg > 0)) {
          loggedExerciseIds.add(se.exerciseId);
        }
      }
    }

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
      healthMetrics,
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
