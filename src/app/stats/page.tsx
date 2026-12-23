"use client";

import { useCallback, useEffect, useState } from "react";
import { Edit2, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CalorieBarChart, DualWeightChart, LineTrendChart } from "@/components/Charts";
import { ModernSelect } from "@/components/ModernSelect";
import { Toast } from "@/components/Toast";
import { formatDisplayDate } from "@/lib/nutrients";

interface AnalyticsData {
  rangeDays: number;
  calorieGoal: number;
  macroGoals: { protein: number; carbs: number; fat: number };
  weightSeries: Array<{ date: string; value: number; avg: number }>;
  calorieSeries: Array<{ date: string; calories: number; protein: number; carbs: number; fat: number }>;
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

  const load = useCallback(async (r: number, exId: string) => {
    const url = `/api/analytics?range=${r}${exId ? `&exerciseId=${encodeURIComponent(exId)}` : ""}`;
    const [aRes, wRes] = await Promise.all([fetch(url), fetch("/api/weight")]);
    if (aRes.ok) {
      const json: AnalyticsData = await aRes.json();
      setData(json);
      if (!exId && json.selectedExerciseId) {
        setExerciseId(json.selectedExerciseId);
      }
    }
    if (wRes.ok) {
      setWeightLogs((await wRes.json()).logs || []);
    }
  }, []);

  useEffect(() => {
    load(range, exerciseId);
  }, [range, exerciseId, load]);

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
    load(range, exerciseId);
  }

  async function deleteWeight(row: WeightRow) {
    await fetch(`/api/weight?id=${row.id}`, { method: "DELETE" });
    load(range, exerciseId);
    flash(`Deleted weigh-in (${formatDisplayDate(row.date)})`, async () => {
      await fetch("/api/weight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: row.date, weightKg: row.weightKg }),
      });
      setToast({ message: "" });
      load(range, exerciseId);
    });
  }

  const strengthPoints = (data?.strengthSeries || []).map((p) => ({
    label: p.date,
    value: p[metric],
  }));

  const avgCalories =
    data && data.calorieSeries.length > 0
      ? Math.round(
          data.calorieSeries.reduce((s, d) => s + d.calories, 0) / data.calorieSeries.length
        )
      : 0;

  const loggedIdSet = new Set(data?.loggedExerciseIds || []);
  const exerciseOptions = (data?.exercises || [])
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
      </section>

      {/* Weight & 7-Day Moving Average */}
      <section className="bento-card p-4 space-y-2.5">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-sm font-bold">Body Weight &amp; 7d Moving Avg</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Dots = daily weigh-in • Solid line = 7-day trend
            </p>
          </div>
          {data?.weightSeries && data.weightSeries.length > 0 && (
            <span className="text-base tabular-nums font-bold">
              {data.weightSeries[data.weightSeries.length - 1].avg.toFixed(1)} kg
            </span>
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
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-sm font-bold">Calories vs. Goal</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Avg {avgCalories} kcal / day
            </p>
          </div>
          <span className="text-xs tabular-nums" style={{ color: "var(--muted)" }}>
            Goal {Math.round(data?.calorieGoal ?? 2600)}
          </span>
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
            <h2 className="text-sm font-bold">Adaptive TDEE &amp; Energy Balance</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              True daily burn estimated from intake &amp; weight trend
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
              {data?.adaptiveTdee.tdee ? `${data.adaptiveTdee.tdee}` : "—"}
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
              {data?.avgWatchBurn ? `${data.avgWatchBurn}` : "—"}
              <span className="text-xs font-normal ml-1" style={{ color: "var(--muted)" }}>
                kcal
              </span>
            </div>
          </div>
        </div>
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {data?.adaptiveTdee.hint}
        </p>
      </section>

      <Toast
        message={toast.message}
        onUndo={toast.onUndo}
        onDismiss={() => setToast({ message: "" })}
      />
    </AppShell>
  );
}
