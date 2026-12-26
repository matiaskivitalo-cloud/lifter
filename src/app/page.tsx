"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Pill,
  Scale,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProgressRing, Sparkline } from "@/components/Charts";
import { Toast } from "@/components/Toast";
import { buildMonthCalendar } from "@/lib/analytics";
import {
  NUTRIENT_CATALOG,
  defaultSupplementLogStep,
  formatDisplayDate,
  roundNutrient,
  shiftIsoDate,
  todayIsoDate,
} from "@/lib/nutrients";

const CATALOG_BY_KEY = new Map(NUTRIENT_CATALOG.map((n) => [n.key, n]));

interface DashboardData {
  date: string;
  totals: Record<string, number>;
  hydration?: {
    loggedWaterMl: number;
    foodWaterMl: number;
    totalWaterMl: number;
  };
  macroGoals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    water: number;
  };
  profile: {
    displayName: string;
    stepGoal: number;
  } | null;
  rdiCoveragePct: number;
  ulExceeded: Array<{ key: string; name: string; amount: number; unit: string; upperLimit: number | null; ulExcess?: number }>;
  lowNutrientsCount: number;
  nutrientStatuses?: Array<{
    id: string;
    key: string;
    name: string;
    category: string;
    unit: string;
    rdi: number;
    amount: number;
    isCustom?: boolean;
    nutrients?: Record<string, number>;
  }>;
  quickLogs?: Array<{
    id: string;
    nutrientKey: string;
    label: string;
    amount: number;
    unit: string;
  }>;
  weight: {
    latest: { date: string; value: number; avg: number } | null;
    delta7d: number | null;
    sparkline: Array<{ date: string; value: number; avg: number }>;
  };
  healthMetric: {
    steps: number | null;
    activeKcal: number | null;
    basalKcal: number | null;
    totalKcal: number | null;
    sleepMinutes: number | null;
    restingHr: number | null;
  } | null;
  completedToday?: boolean;
  activeSession: {
    id: string;
    name: string;
    completedSets: number;
    totalSets: number;
  } | null;
  nextTemplate: {
    id: string;
    name: string;
    exerciseCount: number;
  } | null;
  streak?: {
    current: number;
    best: number;
    trackedToday: boolean;
    trackedDates?: string[];
  };
}

function TodayPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [date, setDate] = useState(todayIsoDate());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWeighModal, setShowWeighModal] = useState(false);
  const [showStreakInfo, setShowStreakInfo] = useState(false);
  const [calView, setCalView] = useState<"month" | "year">("month");
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>(() => {
    const [y, m] = todayIsoDate().split("-").map(Number);
    return { year: y, month: m - 1 };
  });
  const [weightInput, setWeightInput] = useState("");
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void }>({ message: "" });
  const latestWeightRef = useRef<number | null>(null);

  const load = useCallback(async (targetDate: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?date=${targetDate}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load(date);
  }, [date, load]);

  useEffect(() => {
    latestWeightRef.current = data?.weight.latest ? data.weight.latest.value : null;
  }, [data?.weight.latest]);

  useEffect(() => {
    if (searchParams.get("weigh") === "1") {
      setWeightInput(latestWeightRef.current !== null ? String(latestWeightRef.current) : "");
      setShowWeighModal(true);
      router.replace("/", { scroll: false });
    }
  }, [searchParams, router]);

  function flash(message: string, onUndo?: () => void) {
    setToast({ message, onUndo });
    setTimeout(() => {
      setToast((curr) => (curr.message === message ? { message: "" } : curr));
    }, onUndo ? 4500 : 2500);
  }

  async function logQuick(nutrientKey: string, label: string, amount: number, unit: string) {
    const res = await fetch("/api/quick-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, nutrientKey, label, amount, unit }),
    });
    const json = res.ok ? await res.json() : null;
    const createdId: string | undefined = json?.log?.id;
    flash(
      `Added +${amount} ${unit} ${label}`,
      createdId
        ? async () => {
            await fetch(`/api/quick-logs?id=${createdId}`, { method: "DELETE" });
            setToast({ message: "" });
            load(date);
          }
        : undefined
    );
    load(date);
  }

  async function saveWeight(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(weightInput);
    if (!Number.isFinite(val) || val < 20) return;
    setShowWeighModal(false);
    setWeightInput("");
    await fetch("/api/weight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, weightKg: val }),
    });
    flash(`Saved weight: ${val.toFixed(1)} kg`);
    load(date);
  }

  async function startTemplate(templateId: string) {
    const res = await fetch("/api/workouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId }),
    });
    const json = await res.json();
    if (json?.session?.id) {
      router.push(`/lift/${json.session.id}`);
    }
  }

  const cal = Math.round(data?.totals.calories ?? 0);
  const calGoal = data?.macroGoals.calories ?? 2600;
  const calPct = calGoal > 0 ? Math.round((cal / calGoal) * 100) : 0;
  const remaining = Math.max(0, Math.round(calGoal - cal));

  const protein = Math.round(data?.totals.protein ?? 0);
  const carbs = Math.round(data?.totals.carbs ?? 0);
  const fat = Math.round(data?.totals.fat ?? 0);
  const water = Math.round(data?.totals.water ?? 0);
  const creatine = Math.round((data?.totals.creatine ?? 0) * 10) / 10;

  const today = todayIsoDate();
  const [todayY, todayM] = today.split("-").map(Number);
  const todayMonthIndex = todayM - 1;
  const firstTrackedIso = data?.streak?.trackedDates?.[0] ?? today;
  const [firstY, firstM] = firstTrackedIso.split("-").map(Number);
  const firstMonthIndex = firstM - 1;

  const clampMonth = (year: number, month: number) => {
    const idx = year * 12 + month;
    const minIdx = firstY * 12 + firstMonthIndex;
    const maxIdx = todayY * 12 + todayMonthIndex;
    const clamped = Math.max(minIdx, Math.min(maxIdx, idx));
    return { year: Math.floor(clamped / 12), month: clamped % 12 };
  };
  const viewMonth = clampMonth(calMonth.year, calMonth.month);
  const isFirstCalMonth = viewMonth.year === firstY && viewMonth.month === firstMonthIndex;
  const isCurrentCalMonth = viewMonth.year === todayY && viewMonth.month === todayMonthIndex;
  const isFirstCalYear = viewMonth.year <= firstY;
  const isCurrentCalYear = viewMonth.year >= todayY;

  const shiftCalMonth = (delta: -1 | 1) => {
    setCalMonth((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return clampMonth(dt.getUTCFullYear(), dt.getUTCMonth());
    });
  };
  const shiftCalYear = (delta: -1 | 1) => {
    setCalMonth((prev) => clampMonth(prev.year + delta, prev.month));
  };
  const isToday = date === today;
  const isYesterday = date === shiftIsoDate(today, -1);
  const heading = isToday ? "Today" : isYesterday ? "Yesterday" : formatDisplayDate(date);

  return (
    <AppShell
      title={heading}
      subtitle={formatDisplayDate(date)}
      onQuickActionDone={() => load(date)}
      onQuickWeigh={() => {
        setWeightInput(latestWeightRef.current !== null ? String(latestWeightRef.current) : "");
        setShowWeighModal(true);
      }}
      rightSlot={
        <div className="flex items-center gap-1.5">
          {data?.streak && (() => {
            const { current, trackedToday } = data.streak;
            const isLit = trackedToday && current > 0;
            const isAlive = !trackedToday && current > 0;
            return (
              <button
                type="button"
                onClick={() => setShowStreakInfo((v) => !v)}
                aria-label={`Tracking streak: ${current} days`}
                className="h-9 px-2.5 rounded-full flex items-center gap-1 text-xs font-bold tabular-nums border"
                style={
                  isLit
                    ? {
                        backgroundColor: "color-mix(in srgb, #F97316 14%, var(--surface))",
                        borderColor: "color-mix(in srgb, #F97316 38%, transparent)",
                        color: "#F97316",
                      }
                    : isAlive
                    ? {
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text)",
                      }
                    : {
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--muted)",
                      }
                }
              >
                <Flame
                  size={14}
                  fill={isLit ? "#F97316" : "none"}
                  color={isLit ? "#F97316" : isAlive ? "#FB923C" : "var(--muted)"}
                />
                <span>{current}</span>
              </button>
            );
          })()}
          <div className="flex items-center surface-pill rounded-full">
            <button
              onClick={() => setDate(shiftIsoDate(date, -1))}
              className="w-9 h-9 flex items-center justify-center"
              aria-label="Previous day"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setDate(shiftIsoDate(date, 1))}
              disabled={isToday}
              className="w-9 h-9 flex items-center justify-center disabled:opacity-30"
              aria-label="Next day"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      }
    >
      {loading && !data ? (
        <div className="bento-card p-6 text-center text-xs" style={{ color: "var(--muted)" }}>
          Loading daily hub...
        </div>
      ) : (
        <>
          {/* Expandable Tracking Streak Card */}
          {showStreakInfo && data?.streak && (() => {
            const trackedSet = new Set(data.streak.trackedDates || []);
            const { leadingBlanks, days } = buildMonthCalendar(viewMonth.year, viewMonth.month);
            const monthLabel = new Date(Date.UTC(viewMonth.year, viewMonth.month, 1)).toLocaleString(
              "en-US",
              { month: "long", year: "numeric", timeZone: "UTC" }
            );
            const elapsedDays = days.filter((d) => d.iso >= firstTrackedIso && d.iso <= today);
            const trackedInMonth = elapsedDays.filter((d) => trackedSet.has(d.iso)).length;

            const yearStartM = viewMonth.year === firstY ? firstMonthIndex : 0;
            const yearEndM = viewMonth.year === todayY ? todayMonthIndex : 11;
            const yearMonths = Array.from(
              { length: Math.max(0, yearEndM - yearStartM + 1) },
              (_, i) => {
                const m = yearStartM + i;
                const grid = buildMonthCalendar(viewMonth.year, m);
                const mElapsed = grid.days.filter((d) => d.iso >= firstTrackedIso && d.iso <= today);
                const mTracked = mElapsed.filter((d) => trackedSet.has(d.iso)).length;
                const shortLabel = new Date(Date.UTC(viewMonth.year, m, 1)).toLocaleString("en-US", {
                  month: "short",
                  timeZone: "UTC",
                });
                return { month: m, shortLabel, grid, mElapsed: mElapsed.length, mTracked };
              }
            );
            const yearTracked = yearMonths.reduce((s, m) => s + m.mTracked, 0);
            const yearElapsed = yearMonths.reduce((s, m) => s + m.mElapsed, 0);

            return (
              <section
                className="bento-card p-3.5 space-y-3 border"
                style={{
                  borderColor:
                    data.streak.trackedToday && data.streak.current > 0
                      ? "color-mix(in srgb, #F97316 40%, var(--border))"
                      : "var(--border)",
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor:
                          data.streak.current > 0
                            ? "color-mix(in srgb, #F97316 14%, var(--surface))"
                            : "var(--surface)",
                      }}
                    >
                      <Flame
                        size={18}
                        fill={data.streak.trackedToday && data.streak.current > 0 ? "#F97316" : "none"}
                        color={data.streak.current > 0 ? "#F97316" : "var(--muted)"}
                      />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                        <span>{data.streak.current}-day streak</span>
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full surface-pill tabular-nums"
                          style={{ color: "var(--muted)" }}
                        >
                          Best: {data.streak.best}d
                        </span>
                      </div>
                      <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                        {data.streak.trackedToday && data.streak.current > 0
                          ? "Today is tracked — streak locked in."
                          : data.streak.current > 0
                          ? "Log a meal, weigh-in, supplement, or workout today to keep your streak alive."
                          : "Log a meal, weigh-in, supplement, or workout to start your streak."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowStreakInfo(false)}
                    aria-label="Close streak info"
                    className="w-7 h-7 rounded-full surface-pill flex items-center justify-center shrink-0"
                    style={{ color: "var(--muted)" }}
                  >
                    <X size={13} />
                  </button>
                </div>

                {/* Month / Year Tracking Calendar (Green = Tracked, Red = Missed) */}
                <div className="pt-2.5 border-t space-y-2.5" style={{ borderColor: "var(--border)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => (calView === "month" ? shiftCalMonth(-1) : shiftCalYear(-1))}
                        disabled={calView === "month" ? isFirstCalMonth : isFirstCalYear}
                        aria-label={calView === "month" ? "Previous month" : "Previous year"}
                        className="w-8 h-8 rounded-full surface-pill flex items-center justify-center shrink-0 disabled:opacity-30"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span className="text-xs font-bold tabular-nums min-w-[96px] text-center truncate">
                        {calView === "month" ? monthLabel : String(viewMonth.year)}
                      </span>
                      <button
                        type="button"
                        onClick={() => (calView === "month" ? shiftCalMonth(1) : shiftCalYear(1))}
                        disabled={calView === "month" ? isCurrentCalMonth : isCurrentCalYear}
                        aria-label={calView === "month" ? "Next month" : "Next year"}
                        className="w-8 h-8 rounded-full surface-pill flex items-center justify-center shrink-0 disabled:opacity-30"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>

                    <div className="flex items-center p-0.5 rounded-full surface-pill text-[10px] font-bold shrink-0">
                      {(["month", "year"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setCalView(mode)}
                          className="px-2.5 py-1 rounded-full capitalize"
                          style={
                            calView === mode
                              ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                              : { color: "var(--muted)" }
                          }
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  {calView === "month" ? (
                    <>
                      <div
                        className="grid grid-cols-7 text-center text-[10px] font-semibold"
                        style={{ color: "var(--muted)" }}
                      >
                        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((wd) => (
                          <span key={wd}>{wd}</span>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-y-1.5 text-center">
                        {Array.from({ length: leadingBlanks }).map((_, idx) => (
                          <div key={`blank-${idx}`} />
                        ))}
                        {days.map(({ day, iso }) => {
                          const isTracked = trackedSet.has(iso);
                          const isBeforeStart = iso < firstTrackedIso;
                          const isFuture = iso > today;
                          const isInactive = isBeforeStart || isFuture;
                          const isTodayCell = iso === today;
                          const isSelected = iso === date;
                          return (
                            <button
                              key={iso}
                              type="button"
                              disabled={isInactive}
                              onClick={() => setDate(iso)}
                              aria-label={`${formatDisplayDate(iso)}: ${
                                isBeforeStart
                                  ? "before first tracked day"
                                  : isFuture
                                  ? "upcoming"
                                  : isTracked
                                  ? "tracked"
                                  : "missed"
                              }`}
                              className="mx-auto w-9 py-1 rounded-xl flex flex-col items-center justify-center border disabled:cursor-default"
                              style={{
                                borderColor: isSelected && !isInactive ? "var(--primary)" : "transparent",
                                opacity: isInactive ? 0.35 : 1,
                              }}
                            >
                              <span
                                className={`text-[11px] tabular-nums leading-none ${
                                  isTodayCell || (isSelected && !isInactive) ? "font-bold" : "font-medium"
                                }`}
                                style={{ color: isInactive ? "var(--muted)" : "var(--text)" }}
                              >
                                {day}
                              </span>
                              {isInactive ? (
                                <span className="w-2 h-2 mt-1" />
                              ) : isTracked ? (
                                <span
                                  className="w-2 h-2 rounded-full mt-1"
                                  style={{ backgroundColor: "var(--status-ok)" }}
                                />
                              ) : isTodayCell ? (
                                <span
                                  className="w-2 h-2 rounded-full mt-1 border-[1.5px]"
                                  style={{ borderColor: "var(--status-ul)" }}
                                />
                              ) : (
                                <span
                                  className="w-2 h-2 rounded-full mt-1"
                                  style={{ backgroundColor: "var(--status-ul)" }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {yearMonths.map(({ month, shortLabel, grid, mElapsed, mTracked }) => (
                        <button
                          key={month}
                          type="button"
                          onClick={() => {
                            setCalMonth({ year: viewMonth.year, month });
                            setCalView("month");
                          }}
                          className="surface-pill rounded-xl p-2.5 text-left space-y-2 hover:opacity-90 transition-opacity"
                        >
                          <div className="flex items-baseline justify-between gap-1">
                            <span className="text-[11px] font-bold">{shortLabel}</span>
                            <span className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                              {mTracked}/{mElapsed}
                            </span>
                          </div>
                          <div className="grid grid-cols-7 gap-[3px]">
                            {Array.from({ length: grid.leadingBlanks }).map((_, idx) => (
                              <span key={`yb-${idx}`} className="w-1.5 h-1.5" />
                            ))}
                            {grid.days.map(({ iso }) => {
                              const isTracked = trackedSet.has(iso);
                              const isBeforeStart = iso < firstTrackedIso;
                              const isFuture = iso > today;
                              const isTodayCell = iso === today;
                              if (isBeforeStart || isFuture) {
                                return (
                                  <span
                                    key={iso}
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: "var(--border)", opacity: 0.35 }}
                                  />
                                );
                              }
                              if (isTracked) {
                                return (
                                  <span
                                    key={iso}
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: "var(--status-ok)" }}
                                  />
                                );
                              }
                              if (isTodayCell) {
                                return (
                                  <span
                                    key={iso}
                                    className="w-1.5 h-1.5 rounded-full border"
                                    style={{ borderColor: "var(--status-ul)" }}
                                  />
                                );
                              }
                              return (
                                <span
                                  key={iso}
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ backgroundColor: "var(--status-ul)" }}
                                />
                              );
                            })}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    className="flex items-center justify-between text-[10px] pt-1"
                    style={{ color: "var(--muted)" }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: "var(--status-ok)" }}
                        />
                        Tracked
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: "var(--status-ul)" }}
                        />
                        Missed
                      </span>
                    </div>
                    <span className="tabular-nums font-semibold">
                      {calView === "month"
                        ? `${trackedInMonth} / ${elapsedDays.length} days`
                        : `${yearTracked} / ${yearElapsed} days`}
                    </span>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* UL Alert Banner (Distinct Crimson) */}
          {data && data.ulExceeded.length > 0 && (
            <Link
              href="/food?tab=rdi"
              className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs border"
              style={{
                borderColor: "var(--status-ul)",
                backgroundColor: "color-mix(in srgb, var(--status-ul) 12%, var(--card))",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle size={15} style={{ color: "var(--status-ul)" }} className="shrink-0" />
                <span className="truncate">
                  <strong style={{ color: "var(--status-ul)" }}>Upper Limit exceeded:</strong>{" "}
                  {data.ulExceeded.map((n) => n.name).join(", ")}
                </span>
              </div>
              <span className="shrink-0 font-semibold" style={{ color: "var(--status-ul)" }}>
                View
              </span>
            </Link>
          )}

          {/* Hero Bento Card: Calories & Macros */}
          <section className="bento-card p-4 space-y-3">
            <div className="flex items-center gap-4">
              <ProgressRing
                pct={calPct}
                size={104}
                stroke={9}
                color={cal > calGoal ? "var(--status-ul)" : "var(--primary)"}
                label={cal.toLocaleString()}
                sublabel={`of ${calGoal}`}
              />
              <div className="flex-1 space-y-2.5 min-w-0">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold">Calories</span>
                  <span className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                    {cal > calGoal ? `${cal - calGoal} over` : `${remaining} left`}
                  </span>
                </div>

                {[
                  ["Protein", protein, data?.macroGoals.protein ?? 170, "g"],
                  ["Carbs", carbs, data?.macroGoals.carbs ?? 290, "g"],
                  ["Fat", fat, data?.macroGoals.fat ?? 80, "g"],
                ].map(([label, val, goal, unit]) => {
                  const v = Number(val);
                  const g = Number(goal);
                  const pct = g > 0 ? Math.min(100, (v / g) * 100) : 0;
                  return (
                    <div key={String(label)} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span style={{ color: "var(--muted)" }}>{label}</span>
                        <span className="tabular-nums font-semibold">
                          {v} / {g}
                          {unit}
                        </span>
                      </div>
                      <div
                        className="h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: "var(--surface)" }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: "var(--primary)",
                            opacity: pct >= 100 ? 1 : 0.8,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <Link
                href="/food?quick=1"
                className="flex-1 min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                + Log Food
              </Link>
              <Link
                href="/food?tab=rdi"
                className="px-3.5 min-h-[40px] rounded-xl surface-pill text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                RDI{" "}
                <span
                  className="tabular-nums font-bold"
                  style={{
                    color:
                      (data?.rdiCoveragePct ?? 0) >= 85
                        ? "var(--status-ok)"
                        : (data?.rdiCoveragePct ?? 0) >= 50
                        ? "var(--text)"
                        : "var(--status-low)",
                  }}
                >
                  {data?.rdiCoveragePct ?? 0}%
                </span>
              </Link>
            </div>
          </section>

          {/* Compact Quick Log Strip */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              onClick={() => logQuick("water", "Water", 500, "ml")}
              className="bento-card min-h-[64px] py-2.5 px-2 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
            >
              <Droplets size={16} />
              <span className="font-semibold text-[11px]">+500 ml Water</span>
              <span className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                {water} / {data?.macroGoals.water ?? 3000}
              </span>
            </button>

            <button
              onClick={() => logQuick("creatine", "Creatine", 5, "g")}
              className="bento-card min-h-[64px] py-2.5 px-2 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
            >
              <Zap size={16} />
              <span className="font-semibold text-[11px]">+5 g Creatine</span>
              <span
                className="text-[10px] tabular-nums"
                style={{ color: creatine >= 5 ? "var(--status-ok)" : "var(--muted)" }}
              >
                {creatine} g today
              </span>
            </button>

            <Link
              href="/food?ai=label"
              className="bento-card min-h-[64px] py-2.5 px-2 flex flex-col items-center justify-center gap-1"
            >
              <Sparkles size={16} />
              <span className="font-semibold text-[11px]">AI Food</span>
              <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                Scan / Estimate
              </span>
            </Link>
          </div>

          {/* Custom Supplements 1-Tap Strip */}
          {(() => {
            const customSupplements = (data?.nutrientStatuses || []).filter(
              (n) =>
                n.isCustom ||
                (n.category === "custom" &&
                  n.key !== "creatine" &&
                  Object.keys(n.nutrients || {}).length > 0)
            );
            if (customSupplements.length === 0) return null;
            return (
              <section className="bento-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Pill size={14} /> Custom Supplements
                  </span>
                  <Link
                    href="/settings"
                    className="text-[10px] font-semibold"
                    style={{ color: "var(--muted)" }}
                  >
                    Manage
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {customSupplements.map((n) => {
                    const step = defaultSupplementLogStep(n.unit, n.rdi);
                    const met = n.rdi > 0 && n.amount >= n.rdi;
                    const contribSummary = Object.entries(n.nutrients || {})
                      .filter(([, v]) => v > 0)
                      .map(([k, v]) => {
                        const def = CATALOG_BY_KEY.get(k);
                        return `+${roundNutrient(v * step)}${def?.unit || ""} ${def?.name || k}`;
                      })
                      .join(", ");
                    return (
                      <button
                        key={n.key}
                        type="button"
                        onClick={() => logQuick(n.key, n.name, step, n.unit)}
                        className="surface-pill rounded-xl p-2.5 text-left space-y-0.5 active:scale-95 transition-transform"
                      >
                        <div className="text-[11px] font-bold truncate">
                          +{step} {n.unit} {n.name}
                        </div>
                        <div
                          className="text-[10px] tabular-nums font-semibold"
                          style={{ color: met ? "var(--status-ok)" : "var(--muted)" }}
                        >
                          {roundNutrient(n.amount)}
                          {n.rdi > 0 ? ` / ${n.rdi}` : ""} {n.unit} today
                        </div>
                        {contribSummary && (
                          <div
                            className="text-[10px] truncate"
                            style={{ color: "var(--muted)" }}
                            title={contribSummary}
                          >
                            {contribSummary}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* 2-Column Bento Row: Weight + Next/Active Workout */}
          <div className="grid grid-cols-2 gap-3">
            {/* Weight Tile */}
            <button
              onClick={() => {
                setWeightInput(data?.weight.latest ? String(data.weight.latest.value) : "");
                setShowWeighModal(true);
              }}
              className="bento-card p-3.5 text-left space-y-1.5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>
                  Weight • 7d avg
                </span>
                <Scale size={14} style={{ color: "var(--muted)" }} />
              </div>
              <div className="text-xl font-bold tabular-nums">
                {data?.weight.latest ? (
                  <>
                    {data.weight.latest.value.toFixed(1)}{" "}
                    <span className="text-xs font-normal" style={{ color: "var(--muted)" }}>
                      kg
                    </span>
                  </>
                ) : (
                  <span className="text-sm font-semibold">Tap to log</span>
                )}
              </div>
              {data?.weight.sparkline && data.weight.sparkline.length >= 2 && (
                <Sparkline values={data.weight.sparkline.map((p) => p.avg)} />
              )}
              <div className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                {data?.weight.latest
                  ? `Trend ${data.weight.latest.avg.toFixed(1)} kg • Tap to edit`
                  : "Track daily weigh-in"}
              </div>
            </button>

            {/* Workout Tile */}
            <div className="bento-card p-3.5 flex flex-col justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span
                    className="text-[11px] font-medium flex items-center gap-1"
                    style={{
                      color: data?.completedToday && !data?.activeSession
                        ? "var(--status-ok)"
                        : "var(--muted)",
                    }}
                  >
                    {data?.activeSession ? (
                      "In Progress"
                    ) : data?.completedToday ? (
                      <>
                        <CheckCircle2 size={12} /> Done • Next
                      </>
                    ) : (
                      "Up Next"
                    )}
                  </span>
                  <Dumbbell size={14} style={{ color: "var(--muted)" }} />
                </div>
                <div className="text-base font-bold leading-snug">
                  {data?.activeSession?.name || data?.nextTemplate?.name || "New Workout"}
                </div>
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                  {data?.activeSession
                    ? `${data.activeSession.completedSets}/${data.activeSession.totalSets} sets done`
                    : data?.nextTemplate
                    ? `${data.nextTemplate.exerciseCount} exercises`
                    : "Open Lift tab"}
                </div>
              </div>

              {data?.activeSession ? (
                <Link
                  href={`/lift/${data.activeSession.id}`}
                  className="w-full min-h-[40px] rounded-xl flex items-center justify-center text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Resume
                </Link>
              ) : data?.nextTemplate ? (
                <button
                  onClick={() => startTemplate(data.nextTemplate!.id)}
                  className="w-full min-h-[40px] rounded-xl text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Start Lift
                </button>
              ) : (
                <Link
                  href="/lift"
                  className="w-full min-h-[40px] rounded-xl flex items-center justify-center text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Open Lift
                </Link>
              )}
            </div>
          </div>

          {/* Apple Health / Garmin Activity Tile */}
          <section className="bento-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ProgressRing
                  pct={
                    data?.healthMetric?.steps
                      ? (data.healthMetric.steps / (data.profile?.stepGoal ?? 10000)) * 100
                      : 0
                  }
                  size={60}
                  stroke={6}
                  color="var(--primary)"
                  label={
                    data?.healthMetric?.steps
                      ? `${Math.round((data.healthMetric.steps / 1000) * 10) / 10}k`
                      : "—"
                  }
                  sublabel="steps"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Footprints size={14} /> Apple Health / Garmin
                  </div>
                  {data?.healthMetric ? (
                    <div className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                      Burn: {Math.round(data.healthMetric.totalKcal ?? 0)} kcal
                      {data.healthMetric.activeKcal
                        ? ` (${Math.round(data.healthMetric.activeKcal)} active)`
                        : ""}
                      {data.healthMetric.restingHr ? ` • RHR ${data.healthMetric.restingHr}` : ""}
                      {data.healthMetric.sleepMinutes
                        ? ` • Sleep ${Math.floor(data.healthMetric.sleepMinutes / 60)}h ${data.healthMetric.sleepMinutes % 60}m`
                        : ""}
                    </div>
                  ) : (
                    <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                      No synced data for {formatDisplayDate(date)}. Set up the iPhone Shortcut in Settings.
                    </div>
                  )}
                </div>
              </div>
              <Link
                href="/settings#health-sync"
                className="px-3.5 min-h-[38px] rounded-xl surface-pill text-[11px] font-semibold shrink-0 flex items-center"
              >
                {data?.healthMetric ? "Sync Info" : "Setup"}
              </Link>
            </div>
          </section>
        </>
      )}

      {/* Weigh-In Modal */}
      {showWeighModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={saveWeight} className="w-full max-w-xs bento-card p-5 space-y-4">
            <h2 className="text-base font-bold">Log Weight ({formatDisplayDate(date)})</h2>
            <input
              type="number"
              step="0.1"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder="e.g., 82.4"
              autoFocus
              required
              className="w-full rounded-xl px-3.5 py-3 text-lg tabular-nums text-center"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowWeighModal(false)}
                className="min-h-[42px] rounded-xl surface-pill text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                Save kg
              </button>
            </div>
          </form>
        </div>
      )}

      <Toast
        message={toast.message}
        onUndo={toast.onUndo}
        onDismiss={() => setToast({ message: "" })}
      />
    </AppShell>
  );
}

export default function TodayPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-center">Loading today...</div>}>
      <TodayPageInner />
    </Suspense>
  );
}
