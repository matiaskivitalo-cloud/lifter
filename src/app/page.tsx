"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  Footprints,
  Plus,
  Scale,
  Sparkles,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProgressRing, Sparkline } from "@/components/Charts";
import { shiftIsoDate, todayIsoDate } from "@/lib/nutrients";

interface DashboardData {
  date: string;
  totals: Record<string, number>;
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
  ulExceeded: Array<{ key: string; name: string; amount: number; unit: string; upperLimit: number | null }>;
  lowNutrientsCount: number;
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
}

export default function TodayPage() {
  const router = useRouter();
  const [date, setDate] = useState(todayIsoDate());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWeighModal, setShowWeighModal] = useState(false);
  const [weightInput, setWeightInput] = useState("");
  const [showQuickSheet, setShowQuickSheet] = useState(false);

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

  async function logQuick(nutrientKey: string, label: string, amount: number, unit: string) {
    await fetch("/api/quick-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, nutrientKey, label, amount, unit }),
    });
    load(date);
  }

  async function saveWeight(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(weightInput);
    if (!Number.isFinite(val) || val < 20) return;
    await fetch("/api/weight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, weightKg: val }),
    });
    setWeightInput("");
    setShowWeighModal(false);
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

  const isToday = date === todayIsoDate();

  return (
    <AppShell
      title="Today"
      subtitle={date}
      onQuickAdd={() => setShowQuickSheet(true)}
      rightSlot={
        <div className="flex items-center surface-pill rounded-full">
          <button
            onClick={() => setDate(shiftIsoDate(date, -1))}
            className="w-8 h-8 flex items-center justify-center"
            aria-label="Previous day"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => setDate(shiftIsoDate(date, 1))}
            disabled={isToday}
            className="w-8 h-8 flex items-center justify-center disabled:opacity-30"
            aria-label="Next day"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      }
    >
      {loading && !data ? (
        <div className="bento-card p-6 text-center text-xs" style={{ color: "var(--muted)" }}>
          Loading daily hub...
        </div>
      ) : (
        <>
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
          <section className="bento-card p-4 flex items-center gap-4">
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
                <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--muted)" }}>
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
                      <span className="font-mono tabular-nums font-semibold">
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
          </section>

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
                  <span className="text-sm font-semibold">Log Weight</span>
                )}
              </div>
              <Sparkline values={(data?.weight.sparkline || []).map((p) => p.avg)} />
              <div className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                {data?.weight.latest
                  ? `Trend ${data.weight.latest.avg.toFixed(1)} kg${
                      data.weight.delta7d !== null
                        ? ` (${data.weight.delta7d >= 0 ? "+" : ""}${data.weight.delta7d})`
                        : ""
                    }`
                  : "Tap to add entry"}
              </div>
            </button>

            {/* Workout Tile */}
            <div className="bento-card p-3.5 flex flex-col justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>
                    {data?.activeSession ? "In Progress" : "Up Next"}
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
                  className="w-full py-2 rounded-xl text-center text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Resume
                </Link>
              ) : data?.nextTemplate ? (
                <button
                  onClick={() => startTemplate(data.nextTemplate!.id)}
                  className="w-full py-2 rounded-xl text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Start Lift
                </button>
              ) : (
                <Link
                  href="/lift"
                  className="w-full py-2 rounded-xl text-center text-xs font-bold"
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
                      ? `${Math.round(data.healthMetric.steps / 1000 * 10) / 10}k`
                      : "—"
                  }
                  sublabel="steps"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Footprints size={14} /> Apple Health / Garmin
                  </div>
                  {data?.healthMetric ? (
                    <div className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                      Burn: {Math.round(data.healthMetric.totalKcal ?? 0)} kcal
                      {data.healthMetric.activeKcal
                        ? ` (${Math.round(data.healthMetric.activeKcal)} active)`
                        : ""}
                      {data.healthMetric.restingHr ? ` • RHR ${data.healthMetric.restingHr}` : ""}
                    </div>
                  ) : (
                    <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                      No synced data for {date}. Set up the iPhone Shortcut in Settings.
                    </div>
                  )}
                </div>
              </div>
              <Link
                href="/settings#health-sync"
                className="px-3 py-1.5 rounded-xl surface-pill text-[11px] font-semibold shrink-0"
              >
                {data?.healthMetric ? "Sync Info" : "Setup"}
              </Link>
            </div>
          </section>

          {/* Daily RDI Coverage + Quick Logs Bento Card */}
          <section className="bento-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-bold">Daily RDI Coverage</div>
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                  NNR 2023 vitamins &amp; minerals •{" "}
                  <span style={{ color: "var(--status-low)" }}>
                    {data?.lowNutrientsCount ?? 0} low
                  </span>
                  {data && data.ulExceeded.length > 0 && (
                    <>
                      {" • "}
                      <span style={{ color: "var(--status-ul)" }}>
                        {data.ulExceeded.length} over UL
                      </span>
                    </>
                  )}
                </div>
              </div>
              <Link
                href="/food?tab=rdi"
                className="text-lg font-bold tabular-nums"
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
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                onClick={() => logQuick("water", "Water", 500, "ml")}
                className="surface-pill rounded-xl py-2.5 px-2 flex flex-col items-center gap-1 active:scale-95 transition-transform"
              >
                <Droplets size={15} />
                <span className="font-semibold">+500ml</span>
                <span className="text-[10px] font-mono" style={{ color: "var(--muted)" }}>
                  {water} / {data?.macroGoals.water ?? 3000}ml
                </span>
              </button>

              <button
                onClick={() => logQuick("creatine", "Creatine", 5, "g")}
                className="surface-pill rounded-xl py-2.5 px-2 flex flex-col items-center gap-1 active:scale-95 transition-transform"
              >
                <Zap size={15} />
                <span className="font-semibold">+5g Creatine</span>
                <span
                  className="text-[10px] font-mono"
                  style={{ color: creatine >= 5 ? "var(--status-ok)" : "var(--muted)" }}
                >
                  {creatine}g today
                </span>
              </button>

              <Link
                href="/food?quick=1"
                className="surface-pill rounded-xl py-2.5 px-2 flex flex-col items-center gap-1"
              >
                <Sparkles size={15} />
                <span className="font-semibold">AI Food</span>
                <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                  Scan / Log
                </span>
              </Link>
            </div>
          </section>
        </>
      )}

      {/* Weigh-In Modal */}
      {showWeighModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={saveWeight} className="w-full max-w-xs bento-card p-5 space-y-4">
            <h2 className="text-base font-bold">Log Weight ({date})</h2>
            <input
              type="number"
              step="0.1"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder="e.g., 82.4"
              autoFocus
              required
              className="w-full rounded-xl px-3.5 py-3 text-lg font-mono text-center"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowWeighModal(false)}
                className="py-2.5 rounded-xl surface-pill text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                Save kg
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Center + Quick Action Sheet */}
      {showQuickSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3"
          onClick={() => setShowQuickSheet(false)}
        >
          <div
            className="w-full max-w-md bento-card p-4 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs font-bold text-center pb-1" style={{ color: "var(--muted)" }}>
              Quick Action
            </div>
            <Link
              href="/food?quick=1"
              onClick={() => setShowQuickSheet(false)}
              className="w-full py-3 px-4 rounded-xl surface-pill flex items-center gap-3 text-sm font-semibold"
            >
              <Plus size={18} /> Log Food / Barcode / Gemini AI
            </Link>
            <button
              onClick={() => {
                setShowQuickSheet(false);
                setShowWeighModal(true);
              }}
              className="w-full py-3 px-4 rounded-xl surface-pill flex items-center gap-3 text-sm font-semibold"
            >
              <Scale size={18} /> Log Body Weight
            </button>
            <button
              onClick={() => {
                setShowQuickSheet(false);
                logQuick("water", "Water", 500, "ml");
              }}
              className="w-full py-3 px-4 rounded-xl surface-pill flex items-center gap-3 text-sm font-semibold"
            >
              <Droplets size={18} /> Add 500ml Water
            </button>
            <Link
              href="/lift"
              onClick={() => setShowQuickSheet(false)}
              className="w-full py-3 px-4 rounded-xl flex items-center gap-3 text-sm font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              <Dumbbell size={18} /> Start / Resume Workout
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
