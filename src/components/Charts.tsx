"use client";

import { useId, useState } from "react";
import {
  buildSteppedBandPolygon,
  buildSteppedLinePath,
  computeDateTicks,
  computeNiceYAxis,
  computeRollingTrend,
  type DateAxisTick,
} from "@/lib/chart-axes";
import { formatDisplayDate } from "@/lib/nutrients";

function DateAxisTicks({
  ticks,
  padT,
  innerH,
  height,
}: {
  ticks: DateAxisTick[];
  padT: number;
  innerH: number;
  height: number;
}) {
  return (
    <g>
      {ticks.map((tick, idx) => (
        <g key={`${tick.date}-${idx}`}>
          {tick.isMonthStart && (
            <>
              <line
                x1={tick.x}
                y1={padT}
                x2={tick.x}
                y2={padT + innerH}
                stroke="var(--primary)"
                strokeOpacity="0.18"
                strokeDasharray="2 3"
              />
              <line
                x1={tick.x}
                y1={padT + innerH}
                x2={tick.x}
                y2={padT + innerH + 4}
                stroke="var(--text)"
                strokeOpacity="0.55"
              />
            </>
          )}
          {tick.showLabel && (
            <text
              x={tick.x}
              y={height - 4}
              fontSize="9.5"
              fontWeight={tick.isMonthStart ? "700" : "400"}
              fill={tick.isMonthStart ? "var(--text)" : "var(--muted)"}
              textAnchor={tick.anchor}
              className="tabular-nums"
            >
              {tick.label}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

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
  height = 176,
  goal,
  goalLabel,
  bandTolerance,
  showTrend = false,
  preferredStep,
  formatTick,
  formatValue,
  emptyMessage = "No data yet for this period.",
}: {
  data: Array<{ label: string; value: number; detail?: string }>;
  unit?: string;
  color?: string;
  height?: number;
  goal?: number;
  goalLabel?: string;
  bandTolerance?: number;
  showTrend?: boolean;
  preferredStep?: number;
  formatTick?: (v: number) => string;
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
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;

  const useRolling = showTrend && data.length >= 4;
  const trendWin = data.length > 14 ? 7 : 3;
  const trendVals = useRolling ? computeRollingTrend(data.map((d) => d.value), trendWin) : [];

  const allValues = data.map((d) => d.value);
  if (goal !== undefined) {
    if (bandTolerance && bandTolerance > 0) {
      allValues.push(goal - bandTolerance, goal + bandTolerance);
    } else {
      allValues.push(goal);
    }
  }
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const yAxis = computeNiceYAxis(rawMin, rawMax, {
    zeroBased: false,
    preferredStep,
    maxTicks: 7,
  });
  const min = yAxis.min;
  const max = yAxis.max;
  const range = max - min || 1;
  const toY = (v: number) => padT + (1 - (v - min) / range) * innerH;

  const pts = data.map((d, i) => ({
    x: data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW,
    y: toY(d.value),
    ...d,
  }));
  const xs = pts.map((p) => p.x);

  const trendPts = useRolling ? trendVals.map((v, i) => ({ x: xs[i], y: toY(v) })) : [];
  const lineD = buildSmoothPath(useRolling ? trendPts : pts);
  const areaD =
    !useRolling && pts.length > 1
      ? `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";

  const displayIdx = activeIdx !== null && activeIdx < pts.length ? activeIdx : pts.length - 1;
  const activePt = pts[displayIdx];
  const activeMarkerPt = useRolling ? trendPts[displayIdx] : activePt;
  const goalY = goal !== undefined ? toY(goal) : null;
  const bandPoly =
    goal !== undefined && bandTolerance && bandTolerance > 0
      ? buildSteppedBandPolygon(xs, data.map(() => goal), bandTolerance, toY, w - padR)
      : null;

  const tickLabel = (v: number) =>
    formatTick
      ? formatTick(v)
      : formatValue
      ? formatValue(v)
      : yAxis.step < 1
      ? v.toFixed(1)
      : String(Math.round(v));

  const dateTicks = computeDateTicks(
    data.map((d) => d.label),
    xs,
    { padL, rightX: w - padR }
  );

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
        <span className="tabular-nums font-medium" style={{ color: "var(--muted)" }}>
          {formatDisplayDate(activePt.label)}
          {activeIdx === null ? " • latest" : ""}
        </span>
        <span className="tabular-nums font-bold" style={{ color }}>
          {fmt(activePt.value)}
          {useRolling ? (
            <span className="font-normal ml-1.5" style={{ color: "var(--muted)" }}>
              • {trendWin}d trend {fmt(trendVals[displayIdx])}
            </span>
          ) : null}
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
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Gridlines */}
        {yAxis.ticks.map((v, i) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--border)"
                strokeOpacity={i === 0 ? 0.9 : 0.6}
                strokeDasharray={i === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                fontSize="9.5"
                fill="var(--muted)"
                textAnchor="end"
                className="tabular-nums"
              >
                {tickLabel(v)}
              </text>
            </g>
          );
        })}

        <DateAxisTicks ticks={dateTicks} padT={padT} innerH={innerH} height={height} />

        {/* Optional target tolerance band */}
        {bandPoly && <polygon points={bandPoly} fill="var(--status-ok)" fillOpacity="0.14" />}

        {/* Optional reference/goal line */}
        {goalY !== null && (
          <g>
            <line
              x1={padL}
              y1={goalY}
              x2={w - padR}
              y2={goalY}
              stroke="var(--status-ok)"
              strokeWidth="1.4"
              strokeDasharray="4 4"
              strokeOpacity="0.9"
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

        {/* Gradient area (only for non-rolling sparse curves) */}
        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}

        {/* Daily dots (behind bold rolling trend curve) */}
        {useRolling &&
          pts.map((p, i) => {
            const isActive = i === displayIdx;
            return (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={isActive ? 4.4 : 2.3}
                fill={isActive ? "var(--status-low)" : "var(--muted)"}
                fillOpacity={isActive ? 1 : 0.45}
              >
                <title>{`${formatDisplayDate(p.label)}: ${fmt(p.value)}`}</title>
              </circle>
            );
          })}

        {/* Smooth line */}
        {pts.length > 1 && (
          <path
            d={lineD}
            fill="none"
            stroke={color}
            strokeWidth={useRolling ? "2.8" : "2.4"}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active crosshair */}
        <line
          x1={activeMarkerPt.x}
          y1={padT}
          x2={activeMarkerPt.x}
          y2={padT + innerH}
          stroke={color}
          strokeOpacity={activeIdx !== null ? 0.35 : 0}
          strokeDasharray="3 3"
        />

        {/* Points */}
        {useRolling ? (
          <circle
            cx={activeMarkerPt.x}
            cy={activeMarkerPt.y}
            r="4.5"
            fill="var(--card)"
            stroke={color}
            strokeWidth="2.4"
          />
        ) : (
          pts.map((p, i) => {
            const isActive = i === displayIdx;
            const showDot = pts.length <= 16 || isActive || i === 0 || i === pts.length - 1;
            if (!showDot) return null;
            return (
              <g key={i}>
                {isActive && (
                  <circle cx={p.x} cy={p.y} r="6.5" fill={color} fillOpacity="0.18" />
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
          })
        )}
      </svg>
    </div>
  );
}

export function DualWeightChart({
  data,
  height = 180,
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
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;

  const allVals = data.flatMap((d) => [d.value, d.avg]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const yAxis = computeNiceYAxis(rawMin, rawMax, {
    zeroBased: false,
    maxTicks: 6,
  });
  const min = yAxis.min;
  const max = yAxis.max;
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
  const dateTicks = computeDateTicks(
    data.map((d) => d.date),
    rawPts.map((p) => p.x),
    { padL, rightX: w - padR }
  );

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

        {yAxis.ticks.map((v, i) => {
          const y = padT + (1 - (v - min) / range) * innerH;
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--border)"
                strokeOpacity={i === 0 ? 0.9 : 0.6}
                strokeDasharray={i === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                fontSize="9.5"
                fill="var(--muted)"
                textAnchor="end"
                className="tabular-nums"
              >
                {yAxis.step < 1 ? v.toFixed(1) : String(Math.round(v))}
              </text>
            </g>
          );
        })}

        <DateAxisTicks ticks={dateTicks} padT={padT} innerH={innerH} height={height} />

        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}

        {avgPts.length > 1 && (
          <path
            d={avgLineD}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.8"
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
          strokeOpacity={activeIdx !== null ? 0.35 : 0}
          strokeDasharray="3 3"
        />

        {rawPts.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={i === displayIdx ? 4.2 : 2.3}
            fill={i === displayIdx ? "var(--status-low)" : "var(--muted)"}
            fillOpacity={i === displayIdx ? 1 : 0.48}
          >
            <title>{`${formatDisplayDate(data[i].date)}: ${data[i].value} kg (7d avg ${data[i].avg} kg)`}</title>
          </circle>
        ))}

        <circle
          cx={activeAvgPt.x}
          cy={activeAvgPt.y}
          r="4.5"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth="2.4"
        />
        {activeIdx !== null && (
          <circle
            cx={activeRawPt.x}
            cy={activeRawPt.y}
            r="4.4"
            fill="none"
            stroke="var(--status-low)"
            strokeWidth="1.6"
          />
        )}
      </svg>
    </div>
  );
}

export function CalorieBarChart({
  data,
  goal,
  height = 188,
  bandTolerance = 120,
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
  bandTolerance?: number;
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
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const dayGoals = data.map((d) => d.goal ?? goal);
  const trendWin = data.length > 14 ? 7 : 3;
  const trend = computeRollingTrend(data.map((d) => d.calories), trendWin);

  const allVals = data.flatMap((d, i) => [
    d.calories,
    dayGoals[i] - bandTolerance,
    dayGoals[i] + bandTolerance,
  ]);
  const yAxis = computeNiceYAxis(Math.min(...allVals), Math.max(...allVals), {
    zeroBased: false,
    preferredStep: 500,
    maxTicks: 8,
  });
  const toY = (v: number) =>
    padT + (1 - (v - yAxis.min) / (yAxis.max - yAxis.min || 1)) * innerH;
  const xs = data.map((_, i) =>
    data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW
  );
  const bandPoly = buildSteppedBandPolygon(xs, dayGoals, bandTolerance, toY, w - padR);
  const goalPath = buildSteppedLinePath(xs, dayGoals, toY, w - padR);
  const trendPts = trend.map((v, i) => ({ x: xs[i], y: toY(v) }));
  const trendPath = buildSmoothPath(trendPts);
  const dateTicks = computeDateTicks(
    data.map((d) => d.date),
    xs,
    { padL, rightX: w - padR }
  );

  const displayIdx = activeIdx !== null && activeIdx < data.length ? activeIdx : data.length - 1;
  const activeD = data[displayIdx];
  const activeGoal = dayGoals[displayIdx];
  const isOver = activeD.calories > activeGoal + bandTolerance;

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
          <span className="ml-1.5 text-[10px]" style={{ color: "var(--muted)" }}>
            • {trendWin}d trend {Math.round(trend[displayIdx]).toLocaleString()}
          </span>
          {activeD.protein !== undefined && (
            <span className="ml-1.5 text-[10px]" style={{ color: "var(--muted)" }}>
              • P {activeD.protein} • C {activeD.carbs ?? 0} • F {activeD.fat ?? 0}
            </span>
          )}
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        {yAxis.ticks.map((v, i) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--border)"
                strokeOpacity={i === 0 ? 0.9 : 0.6}
                strokeDasharray={i === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                fontSize="9.5"
                fill="var(--muted)"
                textAnchor="end"
                className="tabular-nums"
              >
                {Math.round(v)}
              </text>
            </g>
          );
        })}

        <DateAxisTicks ticks={dateTicks} padT={padT} innerH={innerH} height={height} />

        {/* Shaded target tolerance band */}
        <polygon points={bandPoly} fill="var(--status-ok)" fillOpacity="0.14" />

        {/* Stepped dashed goal line (changes only affect dates after change) */}
        <path
          d={goalPath}
          fill="none"
          stroke="var(--status-ok)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Daily calorie dots */}
        {data.map((d, i) => {
          const isActive = i === displayIdx;
          const overBand = d.calories > dayGoals[i] + bandTolerance;
          return (
            <circle
              key={d.date}
              cx={xs[i]}
              cy={toY(d.calories)}
              r={isActive ? 4.4 : 2.3}
              fill={overBand ? "var(--status-low)" : "var(--muted)"}
              fillOpacity={isActive ? 1 : 0.52}
            >
              <title>{`${formatDisplayDate(d.date)}: ${d.calories} / ${Math.round(dayGoals[i])} kcal`}</title>
            </circle>
          );
        })}

        {/* Bold rolling trend curve */}
        {trendPts.length > 1 && (
          <path
            d={trendPath}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active scrub crosshair */}
        <line
          x1={xs[displayIdx]}
          y1={padT}
          x2={xs[displayIdx]}
          y2={padT + innerH}
          stroke="var(--primary)"
          strokeOpacity={activeIdx !== null ? 0.35 : 0}
          strokeDasharray="3 3"
        />

        {/* Active trend ring */}
        <circle
          cx={xs[displayIdx]}
          cy={trendPts[displayIdx].y}
          r="4.5"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth="2.4"
        />
      </svg>
    </div>
  );
}

export function MetricBarChart({
  data,
  goal,
  unit = "",
  goalMetColor = "var(--status-ok)",
  height = 176,
  bandTolerance,
  formatValue,
  emptyMessage = "No activity data synced for this period.",
}: {
  data: Array<{ date: string; value: number; goal?: number; detail?: string }>;
  goal?: number;
  unit?: string;
  barColor?: string;
  goalMetColor?: string;
  height?: number;
  bandTolerance?: number;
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
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const dayGoals = data.map((d) => d.goal ?? goal);
  const hasGoals = dayGoals.every((g): g is number => g !== undefined);
  const tol = bandTolerance ?? (goal ? Math.round(goal * 0.1) : 0);
  const trendWin = data.length > 14 ? 7 : 3;
  const trend = computeRollingTrend(data.map((d) => d.value), trendWin);

  const allVals = data.flatMap((d, i) => {
    const g = dayGoals[i];
    if (g !== undefined && tol > 0) return [d.value, g - tol, g + tol];
    if (g !== undefined) return [d.value, g];
    return [d.value];
  });
  const yAxis = computeNiceYAxis(Math.min(...allVals), Math.max(...allVals), {
    zeroBased: false,
    maxTicks: 7,
  });
  const toY = (v: number) =>
    padT + (1 - (v - yAxis.min) / (yAxis.max - yAxis.min || 1)) * innerH;
  const xs = data.map((_, i) =>
    data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW
  );
  const bandPoly =
    hasGoals && tol > 0
      ? buildSteppedBandPolygon(xs, dayGoals as number[], tol, toY, w - padR)
      : null;
  const goalPath = hasGoals
    ? buildSteppedLinePath(xs, dayGoals as number[], toY, w - padR)
    : null;
  const trendPts = trend.map((v, i) => ({ x: xs[i], y: toY(v) }));
  const trendPath = buildSmoothPath(trendPts);
  const dateTicks = computeDateTicks(
    data.map((d) => d.date),
    xs,
    { padL, rightX: w - padR }
  );

  const displayIdx = activeIdx !== null && activeIdx < data.length ? activeIdx : data.length - 1;
  const activeD = data[displayIdx];
  const activeGoal = dayGoals[displayIdx];
  const metGoal = activeGoal !== undefined && activeD.value >= activeGoal;

  const shortTick = (v: number) =>
    v >= 1000 ? `${Math.round((v / 1000) * 10) / 10}k` : String(Math.round(v));

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] min-h-[18px]">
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
          <span className="font-normal text-[10px] ml-1.5" style={{ color: "var(--muted)" }}>
            • {trendWin}d trend {Math.round(trend[displayIdx]).toLocaleString()}
          </span>
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        {yAxis.ticks.map((v, i) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--border)"
                strokeOpacity={i === 0 ? 0.9 : 0.6}
                strokeDasharray={i === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                fontSize="9.5"
                fill="var(--muted)"
                textAnchor="end"
                className="tabular-nums"
              >
                {shortTick(v)}
              </text>
            </g>
          );
        })}

        <DateAxisTicks ticks={dateTicks} padT={padT} innerH={innerH} height={height} />

        {bandPoly && <polygon points={bandPoly} fill={goalMetColor} fillOpacity="0.14" />}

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

        {data.map((d, i) => {
          const g = dayGoals[i];
          const hit = g !== undefined && d.value >= g;
          const isActive = i === displayIdx;
          return (
            <circle
              key={d.date}
              cx={xs[i]}
              cy={toY(d.value)}
              r={isActive ? 4.4 : 2.3}
              fill={hit ? goalMetColor : "var(--muted)"}
              fillOpacity={isActive ? 1 : hit ? 0.72 : 0.45}
            >
              <title>{`${formatDisplayDate(d.date)}: ${fmt(d.value)}`}</title>
            </circle>
          );
        })}

        {trendPts.length > 1 && (
          <path
            d={trendPath}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        <line
          x1={xs[displayIdx]}
          y1={padT}
          x2={xs[displayIdx]}
          y2={padT + innerH}
          stroke="var(--primary)"
          strokeOpacity={activeIdx !== null ? 0.35 : 0}
          strokeDasharray="3 3"
        />

        <circle
          cx={xs[displayIdx]}
          cy={trendPts[displayIdx].y}
          r="4.5"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth="2.4"
        />
      </svg>
    </div>
  );
}

export function StackedBurnChart({
  data,
  height = 176,
}: {
  data: Array<{ date: string; basalKcal: number; activeKcal: number; totalKcal: number }>;
  height?: number;
}) {
  const gradId = useId();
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
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const totals = data.map((d) => Math.max(d.totalKcal, d.basalKcal + d.activeKcal));
  const trendWin = data.length > 14 ? 7 : 3;
  const totalTrend = computeRollingTrend(totals, trendWin);
  const yAxis = computeNiceYAxis(Math.min(...totals), Math.max(...totals), {
    zeroBased: false,
    preferredStep: 500,
    maxTicks: 8,
  });
  const toY = (v: number) =>
    padT + (1 - (v - yAxis.min) / (yAxis.max - yAxis.min || 1)) * innerH;
  const xs = data.map((_, i) =>
    data.length === 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW
  );
  const trendPts = totalTrend.map((v, i) => ({ x: xs[i], y: toY(v) }));
  const trendPath = buildSmoothPath(trendPts);
  const areaD =
    trendPts.length > 1
      ? `${trendPath} L ${trendPts[trendPts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${trendPts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";
  const dateTicks = computeDateTicks(
    data.map((d) => d.date),
    xs,
    { padL, rightX: w - padR }
  );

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
            • {trendWin}d trend {Math.round(totalTrend[displayIdx]).toLocaleString()} •{" "}
            <span style={{ color: "#38BDF8" }}>●</span> {Math.round(activeD.activeKcal)} act •{" "}
            {Math.round(activeD.basalKcal)} basal
          </span>
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${w} ${height}`}
        className="touch-none"
        onPointerMove={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerDown={(e) => setActiveIdx(nearestIndex(e, w, xs))}
        onPointerLeave={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yAxis.ticks.map((v, i) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--border)"
                strokeOpacity={i === 0 ? 0.9 : 0.6}
                strokeDasharray={i === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                fontSize="9.5"
                fill="var(--muted)"
                textAnchor="end"
                className="tabular-nums"
              >
                {Math.round(v)}
              </text>
            </g>
          );
        })}

        <DateAxisTicks ticks={dateTicks} padT={padT} innerH={innerH} height={height} />

        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}

        {data.map((d, i) => {
          const isActive = i === displayIdx;
          return (
            <circle
              key={d.date}
              cx={xs[i]}
              cy={toY(totals[i])}
              r={isActive ? 4.4 : 2.3}
              fill="#38BDF8"
              fillOpacity={isActive ? 1 : 0.45}
            >
              <title>{`${formatDisplayDate(d.date)}: ${Math.round(d.totalKcal)} kcal (${Math.round(d.activeKcal)} active + ${Math.round(d.basalKcal)} basal)`}</title>
            </circle>
          );
        })}

        {trendPts.length > 1 && (
          <path
            d={trendPath}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        <line
          x1={xs[displayIdx]}
          y1={padT}
          x2={xs[displayIdx]}
          y2={padT + innerH}
          stroke="#38BDF8"
          strokeOpacity={activeIdx !== null ? 0.35 : 0}
          strokeDasharray="3 3"
        />

        <circle
          cx={xs[displayIdx]}
          cy={trendPts[displayIdx].y}
          r="4.5"
          fill="var(--card)"
          stroke="#38BDF8"
          strokeWidth="2.4"
        />
      </svg>
    </div>
  );
}
