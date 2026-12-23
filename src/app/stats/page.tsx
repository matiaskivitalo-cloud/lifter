"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { CalorieBarChart, DualWeightChart, LineTrendChart } from "@/components/Charts";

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
  selectedExerciseId: string;
  strengthSeries: Array<{
    date: string;
    est1rm: number;
    heaviestKg: number;
    totalVolumeKg: number;
  }>;
}

export default function StatsPage() {
  const [range, setRange] = useState<30 | 90 | 365>(90);
  const [exerciseId, setExerciseId] = useState("");
  const [metric, setMetric] = useState<"est1rm" | "heaviestKg" | "totalVolumeKg">("est1rm");
  const [data, setData] = useState<AnalyticsData | null>(null);

  const load = useCallback(async (r: number, exId: string) => {
    const url = `/api/analytics?range=${r}${exId ? `&exerciseId=${encodeURIComponent(exId)}` : ""}`;
    const res = await fetch(url);
    if (res.ok) {
      const json: AnalyticsData = await res.json();
      setData(json);
      if (!exId && json.selectedExerciseId) {
        setExerciseId(json.selectedExerciseId);
      }
    }
  }, []);

  useEffect(() => {
    load(range, exerciseId);
  }, [range, exerciseId, load]);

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
              className="px-2.5 py-1 rounded-full"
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
          <h2 className="text-sm font-bold">Strength Progress</h2>
          <select
            value={exerciseId}
            onChange={(e) => setExerciseId(e.target.value)}
            className="rounded-xl px-2.5 py-1.5 text-xs max-w-[180px]"
          >
            {(data?.exercises || []).map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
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
              className="py-1.5 rounded-lg"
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
            <span className="text-base font-mono font-bold">
              {data.weightSeries[data.weightSeries.length - 1].avg.toFixed(1)} kg
            </span>
          )}
        </div>
        <DualWeightChart data={data?.weightSeries || []} />
      </section>

      {/* Calories & Macros Over Time */}
      <section className="bento-card p-4 space-y-2.5">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-sm font-bold">Calories vs. Goal</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Avg {avgCalories} kcal / day
            </p>
          </div>
          <span className="text-xs font-mono" style={{ color: "var(--muted)" }}>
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
        <h2 className="text-sm font-bold">Adaptive TDEE &amp; Energy Balance</h2>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="surface-pill rounded-xl p-3 space-y-0.5">
            <div className="text-[11px]" style={{ color: "var(--muted)" }}>
              Adaptive TDEE
            </div>
            <div className="text-xl font-mono font-bold">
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
            <div className="text-xl font-mono font-bold">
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
    </AppShell>
  );
}
