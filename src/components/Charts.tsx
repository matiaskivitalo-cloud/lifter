"use client";

import { useId, useState } from "react";
import { formatDisplayDate, formatShortDate } from "@/lib/nutrients";

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function nearestIndex(
  e: React.PointerEvent<SVGSVGElement>,
  viewBoxW: number,
  xs: number[]
): number {
  if (xs.length <= 1) return 0;
  const rect = e.currentTarget.getBoundingClientRect();
  const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * viewBoxW;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < xs.length; i++) {
    const dist = Math.abs(xs[i] - relX);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function EmptyChart({ message, height }: { message: string; height: number }) {
  return (
    <div
      className="flex items-center justify-center text-xs rounded-xl surface-pill px-4 text-center"
      style={{ height, color: "var(--muted)" }}
    >
      {message}
    </div>
  );
}

export function ProgressRing({
  pct,
  size = 96,
  stroke = 8,
  color = "var(--primary)",
  label,
  sublabel,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamped / 100);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: "rotate(-90deg)" }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeOpacity="0.65"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c.toFixed(2)}
          strokeDashoffset={off.toFixed(2)}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 320ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
        <span className="font-bold tabular-nums" style={{ fontSize: size >= 84 ? 17 : 12 }}>
          {label}
        </span>
        {sublabel && (
          <span className="text-[10px]" style={{ color: "var(--muted)" }}>
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  color = "var(--primary)",
  width = 120,
  height = 30,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  const gradId = useId();
  if (values.length < 2) {
    return (
      <div
        className="flex items-center text-[10px]"
        style={{ height, color: "var(--muted)" }}
      >
        Need 2+ entries
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const padX = 4;
  const padY = 5;
  const pts = values.map((v, i) => ({
    x: padX + (i / (values.length - 1)) * (width - padX * 2),
    y: height - padY - ((v - min) / range) * (height - padY * 2),
  }));
  const lineD = buildSmoothPath(pts);
  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${height} L ${pts[0].x.toFixed(1)} ${height} Z`;
  const last = pts[pts.length - 1];

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} fill="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} />
      <path
        d={lineD}
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.6" fill={color} />
    </svg>
  );
}

export function LineTrendChart({
  data,
  unit = "",
  color = "var(--primary)",
  height = 156,
  goal,
  goalLabel,
  formatValue,
  emptyMessage = "No data yet for this period.",
}: {
  data: Array<{ label: string; value: number; detail?: string }>;
  unit?: string;
  color?: string;
  height?: number;
  goal?: number;
  goalLabel?: string;
  formatValue?: (v: number) => string;
  emptyMessage?: string;
}) {
  const gradId = useId();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <EmptyChart message={emptyMessage} height={height} />;
  }

  const fmt = (v: number) =>
    formatValue ? formatValue(v) : `${Math.round(v * 10) / 10}${unit}`;

  const w = 340;
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;

  const allValues = data.map((d) => d.value);
  if (goal !== undefined) allValues.push(goal);
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const padSpan = rawMax === rawMin ? Math.max(1, Math.round(rawMax * 0.08 * 10) / 10) : (rawMax - rawMin) * 0.12;
  const min = Math.max(0, rawMin - padSpan);
  const max = rawMax + padSpan;
  const mid = (min + max) / 2;
  const range = max - min || 1;

  const pts = data.map((d, i) => ({
    x: data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW,
    y: padT + (1 - (d.value - min) / range) * innerH,
    ...d,
  }));

  const lineD = buildSmoothPath(pts);
  const areaD =
    pts.length > 1
      ? `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";

  const displayIdx = activeIdx !== null && activeIdx < pts.length ? activeIdx : pts.length - 1;
  const activePt = pts[displayIdx];
  const goalY = goal !== undefined ? padT + (1 - (goal - min) / range) * innerH : null;

  const tickLabel = (v: number) =>
    formatValue ? formatValue(v) : String(Math.round(v * 10) / 10);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
        <span className="tabular-nums font-medium" style={{ color: "var(--muted)" }}>
          {formatDisplayDate(activePt.label)}
          {activeIdx === null ? " • latest" : ""}
        </span>
        <span className="tabular-nums font-bold" style={{ color }}>
          {fmt(activePt.value)}
          {activePt.detail ? (
            <span className="font-normal ml-1.5" style={{ color: "var(--muted)" }}>
              {activePt.detail}
            </span>
          ) : null}
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="overflow-visible touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, pts.map((p) => p.x)))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, pts.map((p) => p.x)))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Gridlines */}
        {[
          { y: padT, v: max },
          { y: padT + innerH / 2, v: mid },
          { y: padT + innerH, v: min },
        ].map((g, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={g.y}
              x2={w - padR}
              y2={g.y}
              stroke="var(--border)"
              strokeOpacity={i === 2 ? 0.9 : 0.6}
              strokeDasharray={i === 2 ? undefined : "3 4"}
            />
            <text
              x={padL - 6}
              y={g.y + 3}
              fontSize="9.5"
              fill="var(--muted)"
              textAnchor="end"
              className="tabular-nums"
            >
              {tickLabel(g.v)}
            </text>
          </g>
        ))}

        {/* Optional reference/goal line */}
        {goalY !== null && (
          <g>
            <line
              x1={padL}
              y1={goalY}
              x2={w - padR}
              y2={goalY}
              stroke="var(--status-ok)"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              strokeOpacity="0.85"
            />
            {goalLabel && (
              <text
                x={w - padR}
                y={Math.max(9, goalY - 4)}
                fontSize="9"
                fontWeight="600"
                fill="var(--status-ok)"
                textAnchor="end"
              >
                {goalLabel}
              </text>
            )}
          </g>
        )}

        {/* Gradient area */}
        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}

        {/* Smooth line */}
        {pts.length > 1 && (
          <path
            d={lineD}
            fill="none"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active crosshair */}
        <line
          x1={activePt.x}
          y1={padT}
          x2={activePt.x}
          y2={padT + innerH}
          stroke={color}
          strokeOpacity={activeIdx !== null ? 0.4 : 0}
          strokeDasharray="3 3"
        />

        {/* Points */}
        {pts.map((p, i) => {
          const isActive = i === displayIdx;
          const showDot = pts.length <= 16 || isActive || i === 0 || i === pts.length - 1;
          if (!showDot) return null;
          return (
            <g key={i}>
              {isActive && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="6.5"
                  fill={color}
                  fillOpacity="0.18"
                />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={isActive ? 4 : 2.6}
                fill={isActive ? color : "var(--card)"}
                stroke={color}
                strokeWidth="1.8"
              >
                <title>{`${formatDisplayDate(p.label)}: ${fmt(p.value)}`}</title>
              </circle>
            </g>
          );
        })}

        {/* X-axis dates */}
        <text x={padL} y={height - 4} fontSize="9.5" fill="var(--muted)">
          {formatShortDate(data[0].label)}
        </text>
        {data.length >= 5 && (
          <text
            x={padL + innerW / 2}
            y={height - 4}
            fontSize="9.5"
            fill="var(--muted)"
            textAnchor="middle"
          >
            {formatShortDate(data[Math.floor(data.length / 2)].label)}
          </text>
        )}
        {data.length > 1 && (
          <text x={w - padR} y={height - 4} fontSize="9.5" fill="var(--muted)" textAnchor="end">
            {formatShortDate(data[data.length - 1].label)}
          </text>
        )}
      </svg>
    </div>
  );
}

export function DualWeightChart({
  data,
  height = 160,
}: {
  data: Array<{ date: string; value: number; avg: number }>;
  height?: number;
}) {
  const gradId = useId();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <EmptyChart
        message="Log your daily weight to see your 7-day trend line."
        height={height}
      />
    );
  }

  const w = 340;
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;

  const allVals = data.flatMap((d) => [d.value, d.avg]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padSpan = rawMax === rawMin ? 0.5 : (rawMax - rawMin) * 0.14;
  const min = rawMin - padSpan;
  const max = rawMax + padSpan;
  const mid = (min + max) / 2;
  const range = max - min || 1;

  const toXY = (val: number, i: number) => ({
    x: data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW,
    y: padT + (1 - (val - min) / range) * innerH,
  });

  const rawPts = data.map((d, i) => toXY(d.value, i));
  const avgPts = data.map((d, i) => toXY(d.avg, i));
  const avgLineD = buildSmoothPath(avgPts);
  const areaD =
    avgPts.length > 1
      ? `${avgLineD} L ${avgPts[avgPts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${avgPts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";

  const displayIdx = activeIdx !== null && activeIdx < data.length ? activeIdx : data.length - 1;
  const activeD = data[displayIdx];
  const activeRawPt = rawPts[displayIdx];
  const activeAvgPt = avgPts[displayIdx];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
        <span className="tabular-nums font-medium" style={{ color: "var(--muted)" }}>
          {formatDisplayDate(activeD.date)}
          {activeIdx === null ? " • latest" : ""}
        </span>
        <span className="tabular-nums">
          <strong className="font-bold">{activeD.value.toFixed(1)} kg</strong>
          <span className="ml-1.5" style={{ color: "var(--muted)" }}>
            7d avg {activeD.avg.toFixed(1)}
          </span>
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="overflow-visible touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, rawPts.map((p) => p.x)))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, rawPts.map((p) => p.x)))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[
          { y: padT, v: max },
          { y: padT + innerH / 2, v: mid },
          { y: padT + innerH, v: min },
        ].map((g, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={g.y}
              x2={w - padR}
              y2={g.y}
              stroke="var(--border)"
              strokeOpacity={i === 2 ? 0.9 : 0.6}
              strokeDasharray={i === 2 ? undefined : "3 4"}
            />
            <text
              x={padL - 6}
              y={g.y + 3}
              fontSize="9.5"
              fill="var(--muted)"
              textAnchor="end"
              className="tabular-nums"
            >
              {g.v.toFixed(1)}
            </text>
          </g>
        ))}

        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}

        {rawPts.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--muted)"
            strokeOpacity="0.38"
            strokeWidth="1.2"
            points={rawPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
          />
        )}

        {avgPts.length > 1 && (
          <path
            d={avgLineD}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active crosshair */}
        <line
          x1={activeAvgPt.x}
          y1={padT}
          x2={activeAvgPt.x}
          y2={padT + innerH}
          stroke="var(--primary)"
          strokeOpacity={activeIdx !== null ? 0.4 : 0}
          strokeDasharray="3 3"
        />

        {rawPts.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={i === displayIdx ? 3.5 : 2.1}
            fill={i === displayIdx ? "var(--status-low)" : "var(--muted)"}
            fillOpacity={i === displayIdx ? 1 : 0.65}
          >
            <title>{`${formatDisplayDate(data[i].date)}: ${data[i].value} kg (7d avg ${data[i].avg} kg)`}</title>
          </circle>
        ))}

        <circle
          cx={activeAvgPt.x}
          cy={activeAvgPt.y}
          r="6"
          fill="var(--primary)"
          fillOpacity="0.18"
        />
        <circle
          cx={activeAvgPt.x}
          cy={activeAvgPt.y}
          r="3.6"
          fill="var(--primary)"
        />
        {activeIdx !== null && (
          <circle
            cx={activeRawPt.x}
            cy={activeRawPt.y}
            r="3.8"
            fill="none"
            stroke="var(--status-low)"
            strokeWidth="1.6"
          />
        )}

        <text x={padL} y={height - 4} fontSize="9.5" fill="var(--muted)">
          {formatShortDate(data[0].date)}
        </text>
        {data.length >= 5 && (
          <text
            x={padL + innerW / 2}
            y={height - 4}
            fontSize="9.5"
            fill="var(--muted)"
            textAnchor="middle"
          >
            {formatShortDate(data[Math.floor(data.length / 2)].date)}
          </text>
        )}
        {data.length > 1 && (
          <text x={w - padR} y={height - 4} fontSize="9.5" fill="var(--muted)" textAnchor="end">
            {formatShortDate(data[data.length - 1].date)}
          </text>
        )}
      </svg>
    </div>
  );
}

function computeBarLayout(count: number, padL: number, innerW: number) {
  if (count <= 0) return { barW: 0, gap: 0, startX: padL };
  if (count <= 12) {
    const slotW = innerW / count;
    const barW = Math.min(30, slotW * 0.68);
    const gap = Math.min(8, Math.max(2, slotW - barW));
    const totalW = count * barW + (count - 1) * gap;
    return { barW, gap, startX: padL + (innerW - totalW) / 2 };
  }
  const slotW = innerW / count;
  const gap =
    count > 60
      ? Math.min(0.9, slotW * 0.25)
      : count > 25
      ? Math.min(1.6, slotW * 0.28)
      : Math.min(3, slotW * 0.3);
  const barW = Math.max(0.8, slotW - gap);
  const totalW = count * barW + (count - 1) * gap;
  return { barW, gap, startX: padL + (innerW - totalW) / 2 };
}

function buildSteppedGoalPath(
  goals: number[],
  startX: number,
  barW: number,
  gap: number,
  toY: (g: number) => number
): string {
  if (goals.length === 0) return "";
  let d = "";
  let prevY = toY(goals[0]);
  d += `M ${startX.toFixed(1)} ${prevY.toFixed(1)}`;
  for (let i = 0; i < goals.length; i++) {
    const y = toY(goals[i]);
    const xEnd =
      i === goals.length - 1
        ? startX + i * (barW + gap) + barW
        : startX + (i + 1) * (barW + gap);
    if (i > 0 && Math.abs(y - prevY) > 0.1) {
      d += ` V ${y.toFixed(1)}`;
    }
    d += ` H ${xEnd.toFixed(1)}`;
    prevY = y;
  }
  return d;
}

export function CalorieBarChart({
  data,
  goal,
  height = 152,
}: {
  data: Array<{
    date: string;
    calories: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    goal?: number;
  }>;
  goal: number;
  height?: number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <EmptyChart
        message="Log meals to visualize daily calories vs. goal."
        height={height}
      />
    );
  }

  const w = 400;
  const padL = 44;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const dayGoals = data.map((d) => d.goal ?? goal);
  const maxVal = Math.max(
    ...data.map((d, i) => Math.max(d.calories, dayGoals[i] * 1.12)),
    1
  );
  const midVal = Math.round(maxVal / 2);
  const { barW, gap, startX } = computeBarLayout(data.length, padL, innerW);
  const toY = (v: number) => padT + (1 - v / maxVal) * innerH;
  const goalPath = buildSteppedGoalPath(dayGoals, startX, barW, gap, toY);
  const centers = data.map((_, i) => startX + i * (barW + gap) + barW / 2);

  const displayIdx = activeIdx !== null && activeIdx < data.length ? activeIdx : data.length - 1;
  const activeD = data[displayIdx];
  const activeGoal = dayGoals[displayIdx];
  const isOver = activeD.calories > activeGoal;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
        <span className="tabular-nums font-medium" style={{ color: "var(--muted)" }}>
          {formatDisplayDate(activeD.date)}
          {activeIdx === null ? " • latest" : ""}
        </span>
        <span className="tabular-nums">
          <strong style={{ color: isOver ? "var(--status-low)" : "var(--text)" }}>
            {activeD.calories.toLocaleString()} / {Math.round(activeGoal).toLocaleString()} kcal
          </strong>
          {activeD.protein !== undefined && (
            <span className="ml-1.5 text-[10px]" style={{ color: "var(--muted)" }}>
              P {activeD.protein} • C {activeD.carbs ?? 0} • F {activeD.fat ?? 0}
            </span>
          )}
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, centers))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, centers))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        {[
          { y: padT, v: Math.round(maxVal) },
          { y: padT + innerH / 2, v: midVal },
          { y: padT + innerH, v: 0 },
        ].map((g, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={g.y}
              x2={w - padR}
              y2={g.y}
              stroke="var(--border)"
              strokeOpacity={i === 2 ? 0.9 : 0.6}
              strokeDasharray={i === 2 ? undefined : "3 4"}
            />
            <text
              x={padL - 6}
              y={g.y + 3}
              fontSize="9.5"
              fill="var(--muted)"
              textAnchor="end"
              className="tabular-nums"
            >
              {g.v}
            </text>
          </g>
        ))}

        {data.map((d, i) => {
          const bh = Math.max(2, (d.calories / maxVal) * innerH);
          const x = startX + i * (barW + gap);
          const y = padT + innerH - bh;
          const overGoal = d.calories > dayGoals[i];
          const isSelected = activeIdx === null || i === activeIdx;
          return (
            <rect
              key={d.date}
              x={x}
              y={y}
              width={barW}
              height={bh}
              rx={Math.min(3, barW / 2)}
              fill={overGoal ? "var(--status-low)" : "var(--primary)"}
              opacity={isSelected ? (i === activeIdx ? 1 : 0.85) : 0.35}
            >
              <title>{`${formatDisplayDate(d.date)}: ${d.calories} / ${Math.round(dayGoals[i])} kcal`}</title>
            </rect>
          );
        })}

        {/* Stepped dashed goal line (changes only affect dates after change) */}
        <path
          d={goalPath}
          fill="none"
          stroke="var(--status-ok)"
          strokeWidth="1.7"
          strokeDasharray="4 4"
        />

        {data.length === 1 ? (
          <text
            x={centers[0]}
            y={height - 4}
            fontSize="9.5"
            fill="var(--muted)"
            textAnchor="middle"
          >
            {formatShortDate(data[0].date)}
          </text>
        ) : (
          <>
            <text x={padL} y={height - 4} fontSize="9.5" fill="var(--muted)">
              {formatShortDate(data[0].date)}
            </text>
            {data.length >= 5 && (
              <text
                x={padL + innerW / 2}
                y={height - 4}
                fontSize="9.5"
                fill="var(--muted)"
                textAnchor="middle"
              >
                {formatShortDate(data[Math.floor(data.length / 2)].date)}
              </text>
            )}
            <text x={w - padR} y={height - 4} fontSize="9.5" fill="var(--muted)" textAnchor="end">
              {formatShortDate(data[data.length - 1].date)}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

export function MetricBarChart({
  data,
  goal,
  unit = "",
  barColor = "var(--status-low)",
  goalMetColor = "var(--status-ok)",
  height = 148,
  formatValue,
  emptyMessage = "No activity data synced for this period.",
}: {
  data: Array<{ date: string; value: number; goal?: number; detail?: string }>;
  goal?: number;
  unit?: string;
  barColor?: string;
  goalMetColor?: string;
  height?: number;
  formatValue?: (v: number) => string;
  emptyMessage?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <EmptyChart message={emptyMessage} height={height} />;
  }

  const fmt = (v: number) =>
    formatValue ? formatValue(v) : `${Math.round(v).toLocaleString()}${unit}`;

  const w = 400;
  const padL = 44;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const dayGoals = data.map((d) => d.goal ?? goal);
  const maxVal = Math.max(
    ...data.map((d, i) => Math.max(d.value, dayGoals[i] ? dayGoals[i]! * 1.1 : 0)),
    1
  );
  const midVal = Math.round(maxVal / 2);
  const { barW, gap, startX } = computeBarLayout(data.length, padL, innerW);
  const toY = (v: number) => padT + (1 - v / maxVal) * innerH;
  const hasGoals = dayGoals.every((g): g is number => g !== undefined);
  const goalPath = hasGoals
    ? buildSteppedGoalPath(dayGoals as number[], startX, barW, gap, toY)
    : null;
  const centers = data.map((_, i) => startX + i * (barW + gap) + barW / 2);

  const displayIdx = activeIdx !== null && activeIdx < data.length ? activeIdx : data.length - 1;
  const activeD = data[displayIdx];
  const activeGoal = dayGoals[displayIdx];
  const metGoal = activeGoal !== undefined && activeD.value >= activeGoal;

  const shortTick = (v: number) =>
    v >= 1000 ? `${Math.round((v / 1000) * 10) / 10}k` : String(Math.round(v));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
        <span className="tabular-nums font-medium" style={{ color: "var(--muted)" }}>
          {formatDisplayDate(activeD.date)}
          {activeIdx === null ? " • latest" : ""}
        </span>
        <span
          className="tabular-nums font-bold"
          style={{ color: metGoal ? goalMetColor : "var(--text)" }}
        >
          {fmt(activeD.value)}
          {activeGoal !== undefined ? (
            <span className="font-normal text-[10px] ml-1" style={{ color: "var(--muted)" }}>
              / {Math.round(activeGoal).toLocaleString()}
            </span>
          ) : null}
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, centers))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, centers))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        {[
          { y: padT, v: maxVal },
          { y: padT + innerH / 2, v: midVal },
          { y: padT + innerH, v: 0 },
        ].map((g, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={g.y}
              x2={w - padR}
              y2={g.y}
              stroke="var(--border)"
              strokeOpacity={i === 2 ? 0.9 : 0.6}
              strokeDasharray={i === 2 ? undefined : "3 4"}
            />
            <text
              x={padL - 6}
              y={g.y + 3}
              fontSize="9.5"
              fill="var(--muted)"
              textAnchor="end"
              className="tabular-nums"
            >
              {shortTick(g.v)}
            </text>
          </g>
        ))}

        {data.map((d, i) => {
          const bh = Math.max(2, (d.value / maxVal) * innerH);
          const x = startX + i * (barW + gap);
          const y = padT + innerH - bh;
          const g = dayGoals[i];
          const hit = g !== undefined && d.value >= g;
          const isSelected = activeIdx === null || i === activeIdx;
          return (
            <rect
              key={d.date}
              x={x}
              y={y}
              width={barW}
              height={bh}
              rx={Math.min(3, barW / 2)}
              fill={hit ? goalMetColor : barColor}
              opacity={isSelected ? (i === activeIdx ? 1 : 0.85) : 0.32}
            >
              <title>{`${formatDisplayDate(d.date)}: ${fmt(d.value)}`}</title>
            </rect>
          );
        })}

        {goalPath && (
          <path
            d={goalPath}
            fill="none"
            stroke={goalMetColor}
            strokeWidth="1.5"
            strokeDasharray="4 4"
            strokeOpacity="0.9"
          />
        )}

        <text x={padL} y={height - 4} fontSize="9.5" fill="var(--muted)">
          {formatShortDate(data[0].date)}
        </text>
        {data.length >= 5 && (
          <text
            x={padL + innerW / 2}
            y={height - 4}
            fontSize="9.5"
            fill="var(--muted)"
            textAnchor="middle"
          >
            {formatShortDate(data[Math.floor(data.length / 2)].date)}
          </text>
        )}
        {data.length > 1 && (
          <text x={w - padR} y={height - 4} fontSize="9.5" fill="var(--muted)" textAnchor="end">
            {formatShortDate(data[data.length - 1].date)}
          </text>
        )}
      </svg>
    </div>
  );
}

export function StackedBurnChart({
  data,
  height = 148,
}: {
  data: Array<{ date: string; basalKcal: number; activeKcal: number; totalKcal: number }>;
  height?: number;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <EmptyChart
        message="Sync Apple Health / Garmin to view daily watch burn."
        height={height}
      />
    );
  }

  const w = 400;
  const padL = 44;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(...data.map((d) => Math.max(d.totalKcal, d.basalKcal + d.activeKcal)), 1) * 1.1;
  const midVal = Math.round(maxVal / 2);
  const { barW, gap, startX } = computeBarLayout(data.length, padL, innerW);
  const centers = data.map((_, i) => startX + i * (barW + gap) + barW / 2);

  const displayIdx = activeIdx !== null && activeIdx < data.length ? activeIdx : data.length - 1;
  const activeD = data[displayIdx];

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
        <span className="tabular-nums font-medium" style={{ color: "var(--muted)" }}>
          {formatDisplayDate(activeD.date)}
          {activeIdx === null ? " • latest" : ""}
        </span>
        <span className="tabular-nums">
          <strong>{Math.round(activeD.totalKcal).toLocaleString()} kcal</strong>
          <span className="ml-1.5 text-[10px]" style={{ color: "var(--muted)" }}>
            <span style={{ color: "#38BDF8" }}>●</span> {Math.round(activeD.activeKcal)} act •{" "}
            {Math.round(activeD.basalKcal)} basal
          </span>
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, centers))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, centers))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        {[
          { y: padT, v: Math.round(maxVal) },
          { y: padT + innerH / 2, v: midVal },
          { y: padT + innerH, v: 0 },
        ].map((g, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={g.y}
              x2={w - padR}
              y2={g.y}
              stroke="var(--border)"
              strokeOpacity={i === 2 ? 0.9 : 0.6}
              strokeDasharray={i === 2 ? undefined : "3 4"}
            />
            <text
              x={padL - 6}
              y={g.y + 3}
              fontSize="9.5"
              fill="var(--muted)"
              textAnchor="end"
              className="tabular-nums"
            >
              {g.v}
            </text>
          </g>
        ))}

        {data.map((d, i) => {
          const x = startX + i * (barW + gap);
          const basal = Math.max(0, d.basalKcal);
          const active = Math.max(0, d.activeKcal);
          const basalH = (basal / maxVal) * innerH;
          const activeH = (active / maxVal) * innerH;
          const basalY = padT + innerH - basalH;
          const activeY = basalY - activeH;
          const opacity = activeIdx === null ? 0.88 : i === activeIdx ? 1 : 0.32;
          return (
            <g key={d.date} opacity={opacity}>
              <rect
                x={x}
                y={basalY}
                width={barW}
                height={Math.max(1, basalH)}
                rx={1.5}
                fill="var(--muted)"
                fillOpacity="0.5"
              />
              <rect
                x={x}
                y={activeY}
                width={barW}
                height={Math.max(1, activeH)}
                rx={Math.min(3, barW / 2)}
                fill="#38BDF8"
              />
              <title>{`${formatDisplayDate(d.date)}: ${Math.round(d.totalKcal)} kcal (${Math.round(active)} active + ${Math.round(basal)} basal)`}</title>
            </g>
          );
        })}

        <text x={padL} y={height - 4} fontSize="9.5" fill="var(--muted)">
          {formatShortDate(data[0].date)}
        </text>
        {data.length >= 5 && (
          <text
            x={padL + innerW / 2}
            y={height - 4}
            fontSize="9.5"
            fill="var(--muted)"
            textAnchor="middle"
          >
            {formatShortDate(data[Math.floor(data.length / 2)].date)}
          </text>
        )}
        {data.length > 1 && (
          <text x={w - padR} y={height - 4} fontSize="9.5" fill="var(--muted)" textAnchor="end">
            {formatShortDate(data[data.length - 1].date)}
          </text>
        )}
      </svg>
    </div>
  );
}
