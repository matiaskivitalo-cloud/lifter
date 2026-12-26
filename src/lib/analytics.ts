import { shiftIsoDate } from "./nutrients";

export interface DateValuePoint {
  date: string;
  value: number;
}

export interface MovingAveragePoint {
  date: string;
  value: number;
  avg: number;
}

export interface AdaptiveTDEEResult {
  tdee: number | null;
  avgIntake: number | null;
  weightDeltaKg: number | null;
  daysAnalyzed: number;
  hint: string;
}

export interface GoalSnapshot {
  effectiveDate: string;
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  waterGoalMl: number;
  stepGoal: number;
}

/**
 * Resolves the goal snapshot active on `date` from `historyAsc` (sorted ascending by effectiveDate).
 * Changing a goal only affects dates on or after the change date.
 */
export function resolveGoalForDate<T extends { effectiveDate: string }>(
  date: string,
  historyAsc: T[],
  fallback: T
): T {
  if (historyAsc.length === 0) return fallback;
  let active = historyAsc[0];
  for (const h of historyAsc) {
    if (h.effectiveDate <= date) {
      active = h;
    } else {
      break;
    }
  }
  return active;
}

export interface MuscleVolumeSession {
  completedAt: Date | string | null;
  status: string;
  exercises: Array<{
    exercise: {
      primaryMuscle: string;
      secondaryMusclesJson: string;
    };
    sets: Array<{
      isCompleted: boolean;
    }>;
  }>;
}

export const ALL_MUSCLES = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "abs",
  "traps",
] as const;

export type MuscleGroup = (typeof ALL_MUSCLES)[number];

/**
 * Epley formula for estimated 1RM.
 */
export function calculateEstimated1RM(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  const est = weightKg * (1 + reps / 30);
  return Math.round(est * 10) / 10;
}

/**
 * Rolling moving average over the trailing `windowDays` observations.
 */
export function calculateMovingAverage(
  points: DateValuePoint[],
  windowDays = 7
): MovingAveragePoint[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const result: MovingAveragePoint[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const start = Math.max(0, i - windowDays + 1);
    const slice = sorted.slice(start, i + 1);
    const sum = slice.reduce((acc, p) => acc + p.value, 0);
    const avg = Math.round((sum / slice.length) * 100) / 100;
    result.push({
      date: sorted[i].date,
      value: sorted[i].value,
      avg,
    });
  }
  return result;
}

/**
 * Computes adaptive TDEE from daily calorie intake and weight trend delta.
 * Uses 7,700 kcal ≈ 1 kg body weight change.
 * Requires at least 7 days of overlapping weight and calorie logs.
 */
export function calculateAdaptiveTDEE(
  weights: DateValuePoint[],
  dailyCalories: DateValuePoint[]
): AdaptiveTDEEResult {
  const sortedWeights = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const sortedCalories = [...dailyCalories]
    .filter((c) => c.value > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sortedWeights.length < 2 || sortedCalories.length < 7) {
    const days = Math.min(sortedWeights.length, sortedCalories.length);
    return {
      tdee: null,
      avgIntake:
        sortedCalories.length > 0
          ? Math.round(
              sortedCalories.reduce((s, c) => s + c.value, 0) / sortedCalories.length
            )
          : null,
      weightDeltaKg: null,
      daysAnalyzed: days,
      hint: `Need at least 7 days of calories and 2+ weigh-ins (${sortedCalories.length}/7 cal days, ${sortedWeights.length}/2 weigh-ins).`,
    };
  }

  const firstW = sortedWeights[0];
  const lastW = sortedWeights[sortedWeights.length - 1];
  const d1 = new Date(`${firstW.date}T00:00:00Z`).getTime();
  const d2 = new Date(`${lastW.date}T00:00:00Z`).getTime();
  const spanDays = Math.max(1, Math.round((d2 - d1) / 86400000));

  const avgIntake =
    sortedCalories.reduce((acc, c) => acc + c.value, 0) / sortedCalories.length;
  const weightDeltaKg = lastW.value - firstW.value;
  const dailyEnergyDelta = (weightDeltaKg * 7700) / spanDays;
  const rawTdee = avgIntake - dailyEnergyDelta;
  const tdee = Math.round(Math.max(1000, Math.min(8000, rawTdee)));

  return {
    tdee,
    avgIntake: Math.round(avgIntake),
    weightDeltaKg: Math.round(weightDeltaKg * 100) / 100,
    daysAnalyzed: spanDays,
    hint: `Based on ${spanDays}-day weight trend and ${sortedCalories.length} logged calorie days.`,
  };
}

/**
 * Returns the Monday 00:00 UTC start of the ISO week containing `refDate`.
 */
export function getIsoWeekStart(refDate: Date = new Date()): Date {
  const d = new Date(
    Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate())
  );
  const day = d.getUTCDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

/**
 * Calculates weekly working sets per muscle group for the current ISO week (Mon–Sun).
 * Credits 1.0 set to primaryMuscle and 0.5 set to each secondary muscle.
 */
export function calculateWeeklyMuscleVolume(
  sessions: MuscleVolumeSession[],
  refDate: Date = new Date()
): Record<string, number> {
  const weekStart = getIsoWeekStart(refDate);
  const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);

  const volume: Record<string, number> = {};
  for (const m of ALL_MUSCLES) {
    volume[m] = 0;
  }

  for (const s of sessions) {
    if (s.status !== "completed" || !s.completedAt) continue;
    const completed =
      typeof s.completedAt === "string" ? new Date(s.completedAt) : s.completedAt;
    if (completed < weekStart || completed >= weekEnd) continue;

    for (const se of s.exercises) {
      const completedCount = se.sets.filter((st) => st.isCompleted).length;
      if (completedCount === 0) continue;

      const primary = se.exercise.primaryMuscle.toLowerCase();
      volume[primary] = (volume[primary] ?? 0) + completedCount;

      let secondaries: string[] = [];
      try {
        const parsed = JSON.parse(se.exercise.secondaryMusclesJson);
        if (Array.isArray(parsed)) {
          secondaries = parsed.map((x) => String(x).toLowerCase());
        }
      } catch {
        secondaries = [];
      }

      for (const sec of secondaries) {
        if (sec === primary) continue;
        volume[sec] = (volume[sec] ?? 0) + completedCount * 0.5;
      }
    }
  }

  for (const k of Object.keys(volume)) {
    volume[k] = Math.round(volume[k] * 10) / 10;
  }
  return volume;
}

export interface TrackingStreak {
  current: number;
  best: number;
  trackedToday: boolean;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Calculates consecutive tracked days ending today (or staying alive through
 * yesterday if today has not been logged yet), plus the all-time best streak.
 */
export function calculateTrackingStreak(
  trackedDates: Iterable<string>,
  referenceDate: string
): TrackingStreak {
  const dateSet = new Set<string>();
  for (const d of trackedDates) {
    if (ISO_DAY_RE.test(d) && d <= referenceDate) {
      dateSet.add(d);
    }
  }

  const trackedToday = dateSet.has(referenceDate);
  let current = 0;
  let cursor = trackedToday ? referenceDate : shiftIsoDate(referenceDate, -1);

  if (trackedToday || dateSet.has(cursor)) {
    while (dateSet.has(cursor)) {
      current += 1;
      cursor = shiftIsoDate(cursor, -1);
    }
  }

  const sorted = [...dateSet].sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] === shiftIsoDate(sorted[i - 1], 1)) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
  }

  return { current, best, trackedToday };
}

export interface CalendarDayCell {
  day: number;
  iso: string;
}

/**
 * Builds a Monday-first month calendar grid with leading blank slot count
 * and ISO YYYY-MM-DD strings for every day of the month.
 */
export function buildMonthCalendar(
  year: number,
  monthIndex: number
): { leadingBlanks: number; days: CalendarDayCell[] } {
  const firstDayUtc = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstDayUtc + 6) % 7; // 0=Mon..6=Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const mm = String(monthIndex + 1).padStart(2, "0");

  const days: CalendarDayCell[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({
      day: d,
      iso: `${year}-${mm}-${String(d).padStart(2, "0")}`,
    });
  }
  return { leadingBlanks, days };
}
