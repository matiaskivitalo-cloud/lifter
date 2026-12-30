"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Edit2, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  CalorieBarChart,
  DualWeightChart,
  LineTrendChart,
  MetricBarChart,
  StackedBurnChart,
} from "@/components/Charts";
import { ModernSelect } from "@/components/ModernSelect";
import { Toast } from "@/components/Toast";
import { formatDisplayDate } from "@/lib/nutrients";

interface HealthMetricRow {
  date: string;
  steps: number | null;
  activeKcal: number | null;
  basalKcal: number | null;
  totalKcal: number | null;
  sleepMinutes: number | null;
  restingHr: number | null;
  stepGoal?: number;
}

interface AnalyticsData {
  rangeDays: number;
  calorieGoal: number;
  stepGoal?: number;
  macroGoals: { protein: number; carbs: number; fat: number };
  weightSeries: Array<{ date: string; value: number; avg: number }>;
  calorieSeries: Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    goal?: number;
  }>;
  healthMetrics?: HealthMetricRow[];
  adaptiveTdee: {
    tdee: number | null;
    avgIntake: number | null;
    weightDeltaKg: number | null;
    daysAnalyzed: number;
    hint: string;
  };
  avgWatchBurn: number | null;
  exercises: Array<{ id: string; name: string; primaryMuscle: string }>;
  loggedExerciseIds?: string[];
  selectedExerciseId: string;
  strengthSeries: Array<{
    date: string;
    est1rm: number;
    heaviestKg: number;
    totalVolumeKg: number;
  }>;
}

function formatSleepHours(hours: number): string {
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${m}m`;
}

interface WeightRow {
  id: string;
  date: string;
  weightKg: number;
}

export default function StatsPage() {
  const [range, setRange] = useState<30 | 90 | 365>(90);
  const [exerciseId, setExerciseId] = useState("");
  const [metric, setMetric] = useState<"est1rm" | "heaviestKg" | "totalVolumeKg">("est1rm");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [weightLogs, setWeightLogs] = useState<WeightRow[]>([]);
  const [editingWeightId, setEditingWeightId] = useState<string | null>(null);
  const [editingWeightVal, setEditingWeightVal] = useState("");
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void }>({ message: "" });
  const skipNextExerciseFetchRef = useRef(false);

  const loadAnalytics = useCallback(async (r: number, exId: string) => {
    const url = `/api/analytics?range=${r}${exId ? `&exerciseId=${encodeURIComponent(exId)}` : ""}`;
    const aRes = await fetch(url);
    if (aRes.ok) {
      const json: AnalyticsData = await aRes.json();
      setData(json);
      if (!exId && json.selectedExerciseId) {
        skipNextExerciseFetchRef.current = true;
        setExerciseId(json.selectedExerciseId);
      }
    }
  }, []);

  const loadWeightLogs = useCallback(async () => {
    const wRes = await fetch("/api/weight");
    if (wRes.ok) {
      setWeightLogs((await wRes.json()).logs || []);
    }
  }, []);

  useEffect(() => {
    if (skipNextExerciseFetchRef.current) {
      skipNextExerciseFetchRef.current = false;
      return;
    }
    loadAnalytics(range, exerciseId);
  }, [range, exerciseId, loadAnalytics]);

  useEffect(() => {
    loadWeightLogs();
  }, [loadWeightLogs]);

  function flash(message: string, onUndo?: () => void) {
    setToast({ message, onUndo });
    setTimeout(() => {
      setToast((c) => (c.message === message ? { message: "" } : c));
    }, onUndo ? 5000 : 2500);
  }

  async function saveWeightEdit(row: WeightRow) {
    const val = Number(editingWeightVal);
    if (!Number.isFinite(val) || val < 20) {
      setEditingWeightId(null);
      return;
    }
    await fetch("/api/weight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: row.date, weightKg: val }),
    });
    setEditingWeightId(null);
    flash(`Updated ${formatDisplayDate(row.date)} to ${val.toFixed(1)} kg`);
    loadAnalytics(range, exerciseId);
    loadWeightLogs();
  }

  async function deleteWeight(row: WeightRow) {
    await fetch(`/api/weight?id=${row.id}`, { method: "DELETE" });
    loadAnalytics(range, exerciseId);
    loadWeightLogs();
    flash(`Deleted weigh-in (${formatDisplayDate(row.date)})`, async () => {
      await fetch("/api/weight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: row.date, weightKg: row.weightKg }),
      });
      setToast({ message: "" });
      loadAnalytics(range, exerciseId);
      loadWeightLogs();
    });
  }

  const strengthPoints = (data?.strengthSeries || []).map((p) => ({
    label: p.date,
    value: p[metric],
  }));

  const strengthDelta =
    strengthPoints.length >= 2
      ? Math.round((strengthPoints[strengthPoints.length - 1].value - strengthPoints[0].value) * 10) / 10
      : null;

  const weightDelta =
    data?.weightSeries && data.weightSeries.length >= 2
      ? Math.round(
          (data.weightSeries[data.weightSeries.length - 1].avg - data.weightSeries[0].avg) * 10
        ) / 10
      : null;

  const avgCalories =
    data && data.calorieSeries.length > 0
      ? Math.round(
          data.calorieSeries.reduce((s, d) => s + d.calories, 0) / data.calorieSeries.length
        )
      : 0;

  const healthRows = data?.healthMetrics || [];
  const stepGoal = data?.stepGoal ?? 10000;
  const stepsSeries = healthRows
    .filter((h) => h.steps !== null && h.steps > 0)
    .map((h) => ({ date: h.date, value: h.steps as number, goal: h.stepGoal }));
  const avgSteps =
    stepsSeries.length > 0
      ? Math.round(stepsSeries.reduce((s, d) => s + d.value, 0) / stepsSeries.length)
      : null;

  const burnSeries = healthRows
    .filter((h) => (h.totalKcal ?? 0) > 0 || (h.activeKcal ?? 0) > 0 || (h.basalKcal ?? 0) > 0)
    .map((h) => {
      const activeKcal = h.activeKcal ?? 0;
      const basalKcal = h.basalKcal ?? Math.max(0, (h.totalKcal ?? 0) - activeKcal);
      const totalKcal = h.totalKcal ?? activeKcal + basalKcal;
      return { date: h.date, basalKcal, activeKcal, totalKcal };
    });

  const sleepSeries = healthRows
    .filter((h) => h.sleepMinutes !== null && h.sleepMinutes > 0)
    .map((h) => ({
      label: h.date,
      value: Math.round(((h.sleepMinutes as number) / 60) * 100) / 100,
    }));
  const avgSleepHours =
    sleepSeries.length > 0
      ? sleepSeries.reduce((s, d) => s + d.value, 0) / sleepSeries.length
      : null;

  const rhrSeries = healthRows
    .filter((h) => h.restingHr !== null && h.restingHr > 0)
    .map((h) => ({ label: h.date, value: h.restingHr as number }));
  const avgRhr =
    rhrSeries.length > 0
      ? Math.round(rhrSeries.reduce((s, d) => s + d.value, 0) / rhrSeries.length)
      : null;

  const exerciseOptions = useMemo(() => {
    const loggedIdSet = new Set(data?.loggedExerciseIds || []);
    return (data?.exercises || [])
      .filter((ex) => ex.id && ex.name)
      .slice()
      .sort((a, b) => {
        const aLogged = loggedIdSet.has(a.id) ? 0 : 1;
        const bLogged = loggedIdSet.has(b.id) ? 0 : 1;
        if (aLogged !== bLogged) return aLogged - bLogged;
        return a.name.localeCompare(b.name);
      })
      .map((ex) => ({
        value: ex.id,
        label: ex.name,
        sublabel: ex.primaryMuscle,
        badge: loggedIdSet.has(ex.id) ? "Logged" : undefined,
      }));
  }, [data?.exercises, data?.loggedExerciseIds]);

  return (
    <AppShell
      title="Stats"
      subtitle="Strength, Weight & Energy Trends"
      rightSlot={
        <div className="flex items-center p-0.5 rounded-full surface-pill text-[11px] font-semibold">
          {([30, 90, 365] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className="px-3 min-h-[34px] rounded-full"
              style={
                range === r
                  ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                  : { color: "var(--muted)" }
              }
            >
              {r === 365 ? "1Y" : `${r}D`}
            </button>
          ))}
        </div>
      }
    >
      {/* Strength Progress */}
      <section className="bento-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Strength Progress</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Estimated 1-rep max, heaviest set &amp; volume
            </p>
          </div>
          <ModernSelect
            value={exerciseId}
            onChange={setExerciseId}
            options={exerciseOptions}
            placeholder="Select exercise"
            title="Select Exercise"
            searchable
            searchPlaceholder="Search exercises or muscle..."
            ariaLabel="Select exercise for strength progress"
            className="max-w-[190px] shrink-0"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl surface-pill text-[11px] font-semibold">
          {(
            [
              ["est1rm", "Est. 1RM"],
              ["heaviestKg", "Heaviest"],
              ["totalVolumeKg", "Volume"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setMetric(id)}
              className="min-h-[34px] rounded-lg"
              style={
                metric === id
                  ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                  : { color: "var(--muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>

        <LineTrendChart data={strengthPoints} unit=" kg" />
        {strengthDelta !== null && (
          <div className="flex items-center justify-between text-[11px] pt-0.5" style={{ color: "var(--muted)" }}>
            <span>{strengthPoints.length} logged sessions in range</span>
            <span
              className="tabular-nums font-bold"
              style={{ color: strengthDelta >= 0 ? "var(--status-ok)" : "var(--status-low)" }}
            >
              {strengthDelta >= 0 ? `+${strengthDelta}` : strengthDelta} kg
            </span>
          </div>
        )}
      </section>

      {/* Weight & 7-Day Moving Average */}
      <section className="bento-card p-4 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Body Weight &amp; 7d Moving Avg</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Dots = daily weigh-in • Solid line = 7-day trend
            </p>
          </div>
          {data?.weightSeries && data.weightSeries.length > 0 && (
            <div className="text-right shrink-0">
              <div className="text-base tabular-nums font-bold">
                {data.weightSeries[data.weightSeries.length - 1].avg.toFixed(1)} kg
              </div>
              {weightDelta !== null && (
                <div className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                  {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg trend
                </div>
              )}
            </div>
          )}
        </div>
        <DualWeightChart data={data?.weightSeries || []} />
      </section>

      {/* Weigh-In History (Editable & Deletable with Undo) */}
      {weightLogs.length > 0 && (
        <section className="bento-card p-4 space-y-2.5">
          <h2 className="text-sm font-bold">Recent Weigh-Ins</h2>
          <div className="space-y-1.5">
            {weightLogs.slice(0, 10).map((row) => (
              <div
                key={row.id}
                className="surface-pill rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                {editingWeightId === row.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveWeightEdit(row);
                    }}
                    className="flex items-center gap-2 flex-1"
                  >
                    <span className="tabular-nums" style={{ color: "var(--muted)" }}>
                      {formatDisplayDate(row.date)}
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      value={editingWeightVal}
                      onChange={(e) => setEditingWeightVal(e.target.value)}
                      autoFocus
                      className="w-20 min-h-[36px] rounded-lg px-2 text-center tabular-nums"
                    />
                    <button
                      type="submit"
                      className="px-3 min-h-[36px] rounded-lg text-xs font-bold"
                      style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingWeightId(null)}
                      className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center"
                      aria-label="Cancel"
                    >
                      <X size={13} />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="tabular-nums" style={{ color: "var(--muted)" }}>
                      {formatDisplayDate(row.date)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-bold">{row.weightKg.toFixed(1)} kg</span>
                      <button
                        onClick={() => {
                          setEditingWeightId(row.id);
                          setEditingWeightVal(String(row.weightKg));
                        }}
                        aria-label={`Edit weigh-in ${formatDisplayDate(row.date)}`}
                        className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center"
                        style={{ color: "var(--muted)" }}
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => deleteWeight(row)}
                        aria-label={`Delete weigh-in ${formatDisplayDate(row.date)}`}
                        className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center"
                        style={{ color: "var(--muted)" }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Calories & Macros Over Time */}
      <section className="bento-card p-4 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Calories vs. Goal</h2>
            <p className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
              Avg {avgCalories.toLocaleString()} kcal / day
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] shrink-0" style={{ color: "var(--muted)" }}>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: "var(--primary)" }} />
              7d trend
            </span>
            <span
              className="px-1.5 py-0.5 rounded tabular-nums font-medium"
              style={{
                backgroundColor: "color-mix(in srgb, var(--status-ok) 16%, transparent)",
                color: "var(--status-ok)",
              }}
            >
              ±120 band
            </span>
            <span className="tabular-nums font-semibold" style={{ color: "var(--status-ok)" }}>
              — {Math.round(data?.calorieGoal ?? 2600)}
            </span>
          </div>
        </div>
        <CalorieBarChart
          data={data?.calorieSeries || []}
          goal={data?.calorieGoal ?? 2600}
        />
      </section>

      {/* Adaptive TDEE vs Apple Health / Garmin Burn */}
      <section className="bento-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Adaptive TDEE &amp; Watch Burn</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              True burn from intake &amp; weight vs. Apple Health / Garmin
            </p>
          </div>
          {data?.adaptiveTdee.tdee !== null && (data?.adaptiveTdee.daysAnalyzed ?? 0) < 14 && (
            <span
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
              style={{ backgroundColor: "var(--surface)", color: "var(--status-low)" }}
            >
              Early estimate (&lt;14d)
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="surface-pill rounded-xl p-3 space-y-0.5">
            <div className="text-[11px]" style={{ color: "var(--muted)" }}>
              Adaptive TDEE
            </div>
            <div className="text-xl tabular-nums font-bold">
              {data?.adaptiveTdee.tdee ? `${data.adaptiveTdee.tdee.toLocaleString()}` : "—"}
              <span className="text-xs font-normal ml-1" style={{ color: "var(--muted)" }}>
                kcal
              </span>
            </div>
          </div>
          <div className="surface-pill rounded-xl p-3 space-y-0.5">
            <div className="text-[11px]" style={{ color: "var(--muted)" }}>
              Watch Avg Burn
            </div>
            <div className="text-xl tabular-nums font-bold">
              {data?.avgWatchBurn ? `${data.avgWatchBurn.toLocaleString()}` : "—"}
              <span className="text-xs font-normal ml-1" style={{ color: "var(--muted)" }}>
                kcal
              </span>
            </div>
          </div>
        </div>
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {data?.adaptiveTdee.hint}
        </p>
        {burnSeries.length > 0 && (
          <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border)" }}>
            <div className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
              Daily Watch Burn (Active + Basal)
            </div>
            <StackedBurnChart data={burnSeries} />
          </div>
        )}
      </section>

      {/* Garmin / Apple Health Activity Graphs */}
      {stepsSeries.length > 0 && (
        <section className="bento-card p-4 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Daily Steps</h2>
              <p className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                Avg {avgSteps?.toLocaleString()} steps / day
              </p>
            </div>
            <span className="text-[10px] font-semibold tabular-nums" style={{ color: "var(--status-ok)" }}>
              — Goal {stepGoal.toLocaleString()}
            </span>
          </div>
          <MetricBarChart
            data={stepsSeries}
            goal={stepGoal}
            bandTolerance={1000}
            unit=" steps"
          />
        </section>
      )}

      {sleepSeries.length > 0 && (
        <section className="bento-card p-4 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Sleep Duration</h2>
              <p className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                Avg {avgSleepHours !== null ? formatSleepHours(avgSleepHours) : "—"} / night
              </p>
            </div>
            <span className="text-[10px] font-semibold" style={{ color: "var(--status-ok)" }}>
              8h target
            </span>
          </div>
          <LineTrendChart
            data={sleepSeries}
            color="#A78BFA"
            goal={8}
            goalLabel="8h"
            bandTolerance={0.5}
            showTrend
            preferredStep={1}
            formatTick={(v) => `${Math.round(v * 10) / 10}h`}
            formatValue={formatSleepHours}
          />
        </section>
      )}

      {rhrSeries.length > 0 && (
        <section className="bento-card p-4 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Resting Heart Rate</h2>
              <p className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                Avg {avgRhr} bpm
              </p>
            </div>
            <span className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
              {Math.min(...rhrSeries.map((r) => r.value))}–{Math.max(...rhrSeries.map((r) => r.value))} bpm
            </span>
          </div>
          <LineTrendChart
            data={rhrSeries}
            unit=" bpm"
            color="#F43F5E"
            showTrend
          />
        </section>
      )}

      {stepsSeries.length === 0 && sleepSeries.length === 0 && rhrSeries.length === 0 && burnSeries.length === 0 && (
        <section className="bento-card p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold">Apple Health / Garmin Trends</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Sync steps, sleep, resting HR &amp; watch burn to unlock activity graphs.
            </p>
          </div>
          <a
            href="/settings#health-sync"
            className="px-3.5 min-h-[38px] rounded-xl surface-pill text-[11px] font-semibold shrink-0 flex items-center"
          >
            Setup
          </a>
        </section>
      )}

      <Toast
        message={toast.message}
        onUndo={toast.onUndo}
        onDismiss={() => setToast({ message: "" })}
      />
    </AppShell>
  );
}
