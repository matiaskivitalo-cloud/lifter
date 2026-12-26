"use client";

import { useState } from "react";
import { ALL_MUSCLES } from "@/lib/analytics";

interface VolumeZone {
  label: string;
  range: string;
  fill: string;
  stroke: string;
  opacity: number;
  textColor: string;
}

function getVolumeZone(sets: number): VolumeZone {
  if (!sets || sets <= 0) {
    return {
      label: "Untrained",
      range: "0",
      fill: "var(--surface)",
      stroke: "var(--border)",
      opacity: 1,
      textColor: "var(--muted)",
    };
  }
  if (sets < 4) {
    return {
      label: "Light",
      range: "0.5–3.5",
      fill: "#38BDF8",
      stroke: "#0EA5E9",
      opacity: 0.78,
      textColor: "#38BDF8",
    };
  }
  if (sets < 8) {
    return {
      label: "Moderate",
      range: "4–7.5",
      fill: "#F59E0B",
      stroke: "#D97706",
      opacity: 0.85,
      textColor: "#F59E0B",
    };
  }
  if (sets <= 16) {
    return {
      label: "Optimal",
      range: "8–16",
      fill: "#22C55E",
      stroke: "#16A34A",
      opacity: 0.9,
      textColor: "#22C55E",
    };
  }
  return {
    label: "High",
    range: "16+",
    fill: "#F43F5E",
    stroke: "#E11D48",
    opacity: 0.95,
    textColor: "#F43F5E",
  };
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

const LEGEND_ITEMS = [
  { label: "Untrained", color: "var(--border)" },
  { label: "1–3.5", color: "#38BDF8" },
  { label: "4–7.5", color: "#F59E0B" },
  { label: "8–16", color: "#22C55E" },
  { label: "16+", color: "#F43F5E" },
];

export function MuscleHeatmap({ volume }: { volume: Record<string, number> }) {
  const [selected, setSelected] = useState<string | null>(null);

  const muscleProps = (muscle: string) => {
    const sets = volume[muscle] ?? 0;
    const zone = getVolumeZone(sets);
    const isDimmed = selected !== null && selected !== muscle;
    const isSelected = selected === muscle;
    return {
      fill: zone.fill,
      fillOpacity: isDimmed ? zone.opacity * 0.28 : zone.opacity,
      stroke: isSelected ? "var(--text)" : zone.stroke,
      strokeWidth: isSelected ? 2 : 0.9,
      style: { cursor: "pointer", transition: "fill-opacity 180ms ease, stroke-width 150ms ease" },
      onClick: () => setSelected((curr) => (curr === muscle ? null : muscle)),
      onMouseEnter: () => setSelected(muscle),
      onMouseLeave: () => setSelected(null),
    };
  };

  const sorted = [...ALL_MUSCLES].sort(
    (a, b) => (volume[b] ?? 0) - (volume[a] ?? 0)
  );
  const maxSets = Math.max(16, ...sorted.map((m) => volume[m] ?? 0));

  const activeMuscle = selected ?? sorted[0];
  const activeSets = volume[activeMuscle] ?? 0;
  const activeZone = getVolumeZone(activeSets);

  return (
    <div className="space-y-4">
      {/* Live focus pill */}
      <div className="surface-pill rounded-xl px-3 py-2 flex items-center justify-between text-xs">
        <span className="flex items-center gap-2 font-semibold">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: activeSets > 0 ? activeZone.fill : "var(--border)" }}
          />
          {MUSCLE_LABELS[activeMuscle] || activeMuscle}
          {!selected && (
            <span className="text-[10px] font-normal" style={{ color: "var(--muted)" }}>
              (top)
            </span>
          )}
        </span>
        <span className="tabular-nums font-bold" style={{ color: activeZone.textColor }}>
          {activeSets} {activeSets === 1 ? "set" : "sets"} • {activeZone.label}
        </span>
      </div>

      {/* Sculpted Anatomical Front & Back Body SVGs */}
      <div className="grid grid-cols-2 gap-3 items-center justify-items-center py-1">
        {/* Front View */}
        <div className="flex flex-col items-center gap-1.5">
          <svg viewBox="0 0 140 270" className="w-32 sm:w-36 h-auto">
            {/* Silhouette Head & Neck */}
            <ellipse cx="70" cy="24" rx="14" ry="17" fill="var(--surface)" stroke="var(--border)" strokeWidth="1" />
            <rect x="63" y="40" width="14" height="10" rx="3" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            {/* Hands & Feet outlines */}
            <ellipse cx="18" cy="144" rx="5" ry="7" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            <ellipse cx="122" cy="144" rx="5" ry="7" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            <ellipse cx="52" cy="256" rx="10" ry="5" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            <ellipse cx="88" cy="256" rx="10" ry="5" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />

            {/* Traps */}
            <path d="M51 48 L63 44 L77 44 L89 48 L82 55 L58 55 Z" {...muscleProps("traps")}>
              <title>{`Traps: ${volume.traps ?? 0} sets`}</title>
            </path>

            {/* Chest (Left & Right Pecs) */}
            <path d="M44 57 Q56 54 68.5 58 L68.5 79 Q55 83 43 75 Z" {...muscleProps("chest")}>
              <title>{`Chest: ${volume.chest ?? 0} sets`}</title>
            </path>
            <path d="M96 57 Q84 54 71.5 58 L71.5 79 Q85 83 97 75 Z" {...muscleProps("chest")}>
              <title>{`Chest: ${volume.chest ?? 0} sets`}</title>
            </path>

            {/* Shoulders (Deltoids) */}
            <path d="M43 55 Q31 53 26 67 Q26 76 34 78 Q42 74 43 63 Z" {...muscleProps("shoulders")}>
              <title>{`Shoulders: ${volume.shoulders ?? 0} sets`}</title>
            </path>
            <path d="M97 55 Q109 53 114 67 Q114 76 106 78 Q98 74 97 63 Z" {...muscleProps("shoulders")}>
              <title>{`Shoulders: ${volume.shoulders ?? 0} sets`}</title>
            </path>

            {/* Biceps */}
            <path d="M26 79 Q21 91 23 105 Q29 108 35 103 Q39 90 35 79 Z" {...muscleProps("biceps")}>
              <title>{`Biceps: ${volume.biceps ?? 0} sets`}</title>
            </path>
            <path d="M114 79 Q119 91 117 105 Q111 108 105 103 Q101 90 105 79 Z" {...muscleProps("biceps")}>
              <title>{`Biceps: ${volume.biceps ?? 0} sets`}</title>
            </path>

            {/* Forearms */}
            <path d="M22 108 Q16 121 15 137 L23 137 Q28 122 31 109 Z" {...muscleProps("forearms")}>
              <title>{`Forearms: ${volume.forearms ?? 0} sets`}</title>
            </path>
            <path d="M118 108 Q124 121 125 137 L117 137 Q112 122 109 109 Z" {...muscleProps("forearms")}>
              <title>{`Forearms: ${volume.forearms ?? 0} sets`}</title>
            </path>

            {/* Abs (Core + Obliques silhouette) */}
            <path d="M51 82 Q70 86 89 82 L86 128 Q70 135 54 128 Z" {...muscleProps("abs")}>
              <title>{`Abs: ${volume.abs ?? 0} sets`}</title>
            </path>
            <line x1="70" y1="86" x2="70" y2="129" stroke="var(--bg)" strokeOpacity="0.35" strokeWidth="1" pointerEvents="none" />
            <line x1="54" y1="98" x2="86" y2="98" stroke="var(--bg)" strokeOpacity="0.3" strokeWidth="0.9" pointerEvents="none" />
            <line x1="55" y1="112" x2="85" y2="112" stroke="var(--bg)" strokeOpacity="0.3" strokeWidth="0.9" pointerEvents="none" />

            {/* Hip connector */}
            <path d="M50 128 L90 128 L88 139 L70 144 L52 139 Z" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.7" />

            {/* Quads */}
            <path d="M48 138 Q40 162 46 196 Q54 202 64 195 Q69 169 67 143 Z" {...muscleProps("quads")}>
              <title>{`Quads: ${volume.quads ?? 0} sets`}</title>
            </path>
            <path d="M92 138 Q100 162 94 196 Q86 202 76 195 Q71 169 73 143 Z" {...muscleProps("quads")}>
              <title>{`Quads: ${volume.quads ?? 0} sets`}</title>
            </path>

            {/* Calves (Lower leg front) */}
            <path d="M47 204 Q43 221 48 249 L57 249 Q62 222 60 204 Z" {...muscleProps("calves")}>
              <title>{`Calves: ${volume.calves ?? 0} sets`}</title>
            </path>
            <path d="M93 204 Q97 221 92 249 L83 249 Q78 222 80 204 Z" {...muscleProps("calves")}>
              <title>{`Calves: ${volume.calves ?? 0} sets`}</title>
            </path>
          </svg>
          <span className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
            Front
          </span>
        </div>

        {/* Back View */}
        <div className="flex flex-col items-center gap-1.5">
          <svg viewBox="0 0 140 270" className="w-32 sm:w-36 h-auto">
            {/* Head & Neck */}
            <ellipse cx="70" cy="24" rx="14" ry="17" fill="var(--surface)" stroke="var(--border)" strokeWidth="1" />
            <rect x="63" y="40" width="14" height="10" rx="3" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            {/* Hands & Feet */}
            <ellipse cx="18" cy="144" rx="5" ry="7" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            <ellipse cx="122" cy="144" rx="5" ry="7" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            <ellipse cx="52" cy="256" rx="10" ry="5" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />
            <ellipse cx="88" cy="256" rx="10" ry="5" fill="var(--surface)" stroke="var(--border)" strokeWidth="0.8" />

            {/* Traps (Upper diamond) */}
            <path d="M46 50 L62 43 L78 43 L94 50 L79 70 L61 70 Z" {...muscleProps("traps")}>
              <title>{`Traps: ${volume.traps ?? 0} sets`}</title>
            </path>

            {/* Rear Shoulders */}
            <path d="M43 55 Q31 53 26 67 Q26 76 34 78 Q42 74 43 63 Z" {...muscleProps("shoulders")}>
              <title>{`Shoulders: ${volume.shoulders ?? 0} sets`}</title>
            </path>
            <path d="M97 55 Q109 53 114 67 Q114 76 106 78 Q98 74 97 63 Z" {...muscleProps("shoulders")}>
              <title>{`Shoulders: ${volume.shoulders ?? 0} sets`}</title>
            </path>

            {/* Back / Lats (V-taper) */}
            <path d="M43 60 L61 71 L79 71 L97 60 L90 107 Q70 113 50 107 Z" {...muscleProps("back")}>
              <title>{`Back: ${volume.back ?? 0} sets`}</title>
            </path>
            <line x1="70" y1="71" x2="70" y2="108" stroke="var(--bg)" strokeOpacity="0.35" strokeWidth="1" pointerEvents="none" />

            {/* Triceps */}
            <path d="M26 79 Q21 91 23 105 Q29 108 35 103 Q39 90 35 79 Z" {...muscleProps("triceps")}>
              <title>{`Triceps: ${volume.triceps ?? 0} sets`}</title>
            </path>
            <path d="M114 79 Q119 91 117 105 Q111 108 105 103 Q101 90 105 79 Z" {...muscleProps("triceps")}>
              <title>{`Triceps: ${volume.triceps ?? 0} sets`}</title>
            </path>

            {/* Forearms */}
            <path d="M22 108 Q16 121 15 137 L23 137 Q28 122 31 109 Z" {...muscleProps("forearms")}>
              <title>{`Forearms: ${volume.forearms ?? 0} sets`}</title>
            </path>
            <path d="M118 108 Q124 121 125 137 L117 137 Q112 122 109 109 Z" {...muscleProps("forearms")}>
              <title>{`Forearms: ${volume.forearms ?? 0} sets`}</title>
            </path>

            {/* Glutes */}
            <path d="M48 110 Q60 107 69 112 L69 138 Q56 144 46 135 Q43 123 48 110 Z" {...muscleProps("glutes")}>
              <title>{`Glutes: ${volume.glutes ?? 0} sets`}</title>
            </path>
            <path d="M92 110 Q80 107 71 112 L71 138 Q84 144 94 135 Q97 123 92 110 Z" {...muscleProps("glutes")}>
              <title>{`Glutes: ${volume.glutes ?? 0} sets`}</title>
            </path>

            {/* Hamstrings */}
            <path d="M47 141 Q41 168 47 197 Q55 202 64 195 Q68 170 67 143 Z" {...muscleProps("hamstrings")}>
              <title>{`Hamstrings: ${volume.hamstrings ?? 0} sets`}</title>
            </path>
            <path d="M93 141 Q99 168 93 197 Q85 202 76 195 Q72 170 73 143 Z" {...muscleProps("hamstrings")}>
              <title>{`Hamstrings: ${volume.hamstrings ?? 0} sets`}</title>
            </path>

            {/* Calves (Diamond gastrocnemius) */}
            <path d="M47 204 Q41 219 48 249 L57 249 Q65 219 60 204 Z" {...muscleProps("calves")}>
              <title>{`Calves: ${volume.calves ?? 0} sets`}</title>
            </path>
            <path d="M93 204 Q99 219 92 249 L83 249 Q75 219 80 204 Z" {...muscleProps("calves")}>
              <title>{`Calves: ${volume.calves ?? 0} sets`}</title>
            </path>
          </svg>
          <span className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
            Back
          </span>
        </div>
      </div>

      {/* 5-Tier Color Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[10px] font-medium px-1">
        {LEGEND_ITEMS.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5" style={{ color: "var(--muted)" }}>
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: item.color }}
            />
            {item.label}
          </span>
        ))}
      </div>

      {/* Breakdown Bars colored to match the body heatmap */}
      <div className="space-y-2">
        {sorted.map((m) => {
          const sets = volume[m] ?? 0;
          const zone = getVolumeZone(sets);
          const pct = Math.min(100, (sets / maxSets) * 100);
          const isSelected = selected === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => setSelected((curr) => (curr === m ? null : m))}
              onMouseEnter={() => setSelected(m)}
              onMouseLeave={() => setSelected(null)}
              className="w-full text-left space-y-1 rounded-xl px-2 py-1.5 transition-colors"
              style={isSelected ? { backgroundColor: "var(--surface)" } : undefined}
            >
              <div className="flex justify-between items-center text-xs">
                <span className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: sets > 0 ? zone.fill : "var(--border)" }}
                  />
                  <span className="font-medium">{MUSCLE_LABELS[m] || m}</span>
                  <span className="text-[10px] font-semibold" style={{ color: zone.textColor }}>
                    {zone.label}
                  </span>
                </span>
                <span
                  className="tabular-nums font-semibold"
                  style={{ color: sets > 0 ? "var(--text)" : "var(--muted)" }}
                >
                  {sets} {sets === 1 ? "set" : "sets"}
                </span>
              </div>
              <div
                className="h-2 rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--surface)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${sets > 0 ? Math.max(4, pct) : 0}%`,
                    backgroundColor: zone.fill,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[11px]" style={{ color: "var(--muted)" }}>
        Current ISO week (Mon–Sun). Primary muscle = 1.0 set, secondary = 0.5 set per completed working set.
      </p>
    </div>
  );
}
