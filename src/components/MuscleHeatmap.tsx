"use client";

import { ALL_MUSCLES } from "@/lib/analytics";

function muscleOpacity(sets: number): number {
  if (!sets || sets <= 0) return 0.14;
  if (sets < 4) return 0.35;
  if (sets < 8) return 0.58;
  if (sets < 12) return 0.78;
  return 1;
}

const MUSCLE_LABELS: Record<string, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  abs: "Abs",
  traps: "Traps",
};

export function MuscleHeatmap({ volume }: { volume: Record<string, number> }) {
  const fillFor = (muscle: string) => ({
    fill: "var(--primary)",
    fillOpacity: muscleOpacity(volume[muscle] ?? 0),
    stroke: "var(--border)",
    strokeWidth: 1,
  });

  const sorted = [...ALL_MUSCLES].sort(
    (a, b) => (volume[b] ?? 0) - (volume[a] ?? 0)
  );
  const maxSets = Math.max(12, ...sorted.map((m) => volume[m] ?? 0));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 items-center justify-items-center py-2">
        {/* Front Body SVG */}
        <div className="flex flex-col items-center gap-1.5">
          <svg viewBox="0 0 120 230" className="w-28 h-52">
            {/* Head */}
            <circle cx="60" cy="20" r="13" fill="var(--surface)" stroke="var(--border)" />
            {/* Traps */}
            <path d="M44 36 L60 32 L76 36 L74 44 L46 44 Z" {...fillFor("traps")} />
            {/* Chest */}
            <rect x="38" y="46" width="21" height="22" rx="5" {...fillFor("chest")} />
            <rect x="61" y="46" width="21" height="22" rx="5" {...fillFor("chest")} />
            {/* Shoulders */}
            <ellipse cx="30" cy="50" rx="8" ry="11" {...fillFor("shoulders")} />
            <ellipse cx="90" cy="50" rx="8" ry="11" {...fillFor("shoulders")} />
            {/* Biceps */}
            <rect x="20" y="63" width="11" height="25" rx="5" {...fillFor("biceps")} />
            <rect x="89" y="63" width="11" height="25" rx="5" {...fillFor("biceps")} />
            {/* Forearms */}
            <rect x="17" y="90" width="9" height="28" rx="4" {...fillFor("forearms")} />
            <rect x="94" y="90" width="9" height="28" rx="4" {...fillFor("forearms")} />
            {/* Abs */}
            <rect x="44" y="70" width="32" height="44" rx="6" {...fillFor("abs")} />
            {/* Quads */}
            <rect x="38" y="118" width="19" height="48" rx="7" {...fillFor("quads")} />
            <rect x="63" y="118" width="19" height="48" rx="7" {...fillFor("quads")} />
            {/* Calves (front lower leg outline) */}
            <rect x="41" y="170" width="14" height="40" rx="6" {...fillFor("calves")} />
            <rect x="65" y="170" width="14" height="40" rx="6" {...fillFor("calves")} />
          </svg>
          <span className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>
            Front
          </span>
        </div>

        {/* Back Body SVG */}
        <div className="flex flex-col items-center gap-1.5">
          <svg viewBox="0 0 120 230" className="w-28 h-52">
            {/* Head */}
            <circle cx="60" cy="20" r="13" fill="var(--surface)" stroke="var(--border)" />
            {/* Traps */}
            <path d="M40 36 L60 30 L80 36 L74 46 L46 46 Z" {...fillFor("traps")} />
            {/* Shoulders */}
            <ellipse cx="30" cy="50" rx="8" ry="11" {...fillFor("shoulders")} />
            <ellipse cx="90" cy="50" rx="8" ry="11" {...fillFor("shoulders")} />
            {/* Back / Lats */}
            <path d="M39 49 L81 49 L74 96 L46 96 Z" {...fillFor("back")} />
            {/* Triceps */}
            <rect x="20" y="63" width="11" height="25" rx="5" {...fillFor("triceps")} />
            <rect x="89" y="63" width="11" height="25" rx="5" {...fillFor("triceps")} />
            {/* Forearms */}
            <rect x="17" y="90" width="9" height="28" rx="4" {...fillFor("forearms")} />
            <rect x="94" y="90" width="9" height="28" rx="4" {...fillFor("forearms")} />
            {/* Glutes */}
            <rect x="40" y="98" width="19" height="24" rx="8" {...fillFor("glutes")} />
            <rect x="61" y="98" width="19" height="24" rx="8" {...fillFor("glutes")} />
            {/* Hamstrings */}
            <rect x="38" y="124" width="19" height="42" rx="7" {...fillFor("hamstrings")} />
            <rect x="63" y="124" width="19" height="42" rx="7" {...fillFor("hamstrings")} />
            {/* Calves */}
            <rect x="41" y="170" width="14" height="40" rx="6" {...fillFor("calves")} />
            <rect x="65" y="170" width="14" height="40" rx="6" {...fillFor("calves")} />
          </svg>
          <span className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>
            Back
          </span>
        </div>
      </div>

      {/* Breakdown Bars with Weekly Volume Landmarks */}
      <div className="space-y-2">
        {sorted.map((m) => {
          const sets = volume[m] ?? 0;
          const pct = Math.min(100, (sets / maxSets) * 100);
          const band =
            sets <= 0
              ? { label: "Untrained", color: "var(--muted)" }
              : sets < 8
              ? { label: "Low", color: "var(--status-low)" }
              : sets <= 16
              ? { label: "Optimal", color: "var(--status-ok)" }
              : { label: "High", color: "var(--status-mid)" };
          return (
            <div key={m} className="space-y-1">
              <div className="flex justify-between items-center text-xs">
                <span className="flex items-center gap-2">
                  <span>{MUSCLE_LABELS[m] || m}</span>
                  <span className="text-[10px] font-medium" style={{ color: band.color }}>
                    {band.label}
                  </span>
                </span>
                <span className="font-mono tabular-nums" style={{ color: sets > 0 ? "var(--text)" : "var(--muted)" }}>
                  {sets} {sets === 1 ? "set" : "sets"}
                </span>
              </div>
              <div
                className="h-2 rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--surface)" }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: "var(--primary)",
                    opacity: sets > 0 ? 0.85 : 0.1,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px]" style={{ color: "var(--muted)" }}>
        Current ISO week (Mon–Sun). Primary muscle = 1.0 set, secondary = 0.5 set per completed working set.
      </p>
    </div>
  );
}
