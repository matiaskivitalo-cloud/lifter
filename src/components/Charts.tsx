"use client";

import { formatDisplayDate, formatShortDate } from "@/lib/nutrients";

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
  color = "var(--secondary)",
  width = 120,
  height = 28,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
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
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (width - 4) + 2;
      const y = height - 4 - ((v - min) / range) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} fill="none">
      <polyline
        points={points}
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LineTrendChart({
  data,
  unit = "",
  color = "var(--primary)",
  height = 140,
}: {
  data: Array<{ label: string; value: number }>;
  unit?: string;
  color?: string;
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs rounded-xl surface-pill"
        style={{ height, color: "var(--muted)" }}
      >
        No data yet for this period.
      </div>
    );
  }
  const w = 320;
  const padX = 32;
  const padY = 16;
  const values = data.map((d) => d.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const flatPad = rawMax === rawMin ? Math.max(1, Math.round(rawMax * 0.05 * 10) / 10) : 0;
  const min = Math.max(0, rawMin - flatPad);
  const max = rawMax + flatPad;
  const range = max - min || 1;

  const pts = data.map((d, i) => {
    const x =
      data.length === 1
        ? w / 2
        : padX + (i / (data.length - 1)) * (w - padX * 2);
    const y = padY + (1 - (d.value - min) / range) * (height - padY * 2 - 14);
    return { x, y, ...d };
  });

  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${height}`} className="overflow-visible">
      <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="var(--border)" strokeDasharray="3 3" />
      <line
        x1={padX}
        y1={height - padY - 14}
        x2={w - padX}
        y2={height - padY - 14}
        stroke="var(--border)"
        strokeDasharray="3 3"
      />
      <text x={2} y={padY + 4} fontSize="10" fill="var(--muted)">
        {Math.round(max * 10) / 10}
      </text>
      <text x={2} y={height - padY - 10} fontSize="10" fill="var(--muted)">
        {Math.round(min * 10) / 10}
      </text>
      {pts.length > 1 && (
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
      )}
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="3.5" fill={color}>
            <title>{`${formatDisplayDate(p.label)}: ${p.value}${unit}`}</title>
          </circle>
        </g>
      ))}
      <text x={padX} y={height - 2} fontSize="10" fill="var(--muted)">
        {formatShortDate(data[0].label)}
      </text>
      {data.length > 1 && (
        <text
          x={w - padX}
          y={height - 2}
          fontSize="10"
          fill="var(--muted)"
          textAnchor="end"
        >
          {formatShortDate(data[data.length - 1].label)}
        </text>
      )}
    </svg>
  );
}

export function DualWeightChart({
  data,
  height = 140,
}: {
  data: Array<{ date: string; value: number; avg: number }>;
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs rounded-xl surface-pill"
        style={{ height, color: "var(--muted)" }}
      >
        Log your daily weight to see your 7-day trend line.
      </div>
    );
  }
  const w = 320;
  const padX = 36;
  const padY = 16;
  const allVals = data.flatMap((d) => [d.value, d.avg]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const flatPad = rawMax === rawMin ? 0.5 : 0;
  const min = rawMin - flatPad;
  const max = rawMax + flatPad;
  const range = max - min || 1;

  const toXY = (val: number, i: number) => ({
    x: data.length === 1 ? w / 2 : padX + (i / (data.length - 1)) * (w - padX * 2),
    y: padY + (1 - (val - min) / range) * (height - padY * 2 - 14),
  });

  const rawPts = data.map((d, i) => toXY(d.value, i));
  const avgPts = data.map((d, i) => toXY(d.avg, i));

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${height}`}>
      <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="var(--border)" strokeDasharray="3 3" />
      <line
        x1={padX}
        y1={height - padY - 14}
        x2={w - padX}
        y2={height - padY - 14}
        stroke="var(--border)"
        strokeDasharray="3 3"
      />
      <text x={2} y={padY + 4} fontSize="10" fill="var(--muted)">
        {max.toFixed(1)}
      </text>
      <text x={2} y={height - padY - 10} fontSize="10" fill="var(--muted)">
        {min.toFixed(1)}
      </text>
      {rawPts.length > 1 && (
        <polyline
          fill="none"
          stroke="var(--muted)"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          points={rawPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
        />
      )}
      {avgPts.length > 1 && (
        <polyline
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={avgPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
        />
      )}
      {rawPts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="var(--muted)">
          <title>{`${formatDisplayDate(data[i].date)}: ${data[i].value} kg (7d avg ${data[i].avg} kg)`}</title>
        </circle>
      ))}
      <text x={padX} y={height - 2} fontSize="10" fill="var(--muted)">
        {formatShortDate(data[0].date)}
      </text>
      {data.length > 1 && (
        <text x={w - padX} y={height - 2} fontSize="10" fill="var(--muted)" textAnchor="end">
          {formatShortDate(data[data.length - 1].date)}
        </text>
      )}
    </svg>
  );
}

export function CalorieBarChart({
  data,
  goal,
  height = 135,
}: {
  data: Array<{ date: string; calories: number }>;
  goal: number;
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs rounded-xl surface-pill"
        style={{ height, color: "var(--muted)" }}
      >
        Log meals to visualize daily calories vs. goal.
      </div>
    );
  }
  const w = 320;
  const padLeft = 36;
  const padRight = 12;
  const padBottom = 20;
  const padTop = 12;
  const innerW = w - padLeft - padRight;
  const maxVal = Math.max(goal * 1.15, ...data.map((d) => d.calories), 1);
  const midVal = Math.round(maxVal / 2);
  const innerH = height - padTop - padBottom;
  const barGap = 4;
  const barW = Math.min(34, Math.max(4, (innerW - barGap * (data.length - 1)) / data.length));
  const totalBarsW = data.length * barW + Math.max(0, data.length - 1) * barGap;
  const startX = padLeft + (innerW - totalBarsW) / 2;
  const goalY = padTop + (1 - goal / maxVal) * innerH;

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${height}`}>
      {/* Horizontal gridlines & Y-axis ticks */}
      <line x1={padLeft} y1={padTop} x2={w - padRight} y2={padTop} stroke="var(--border)" strokeDasharray="3 3" />
      <line x1={padLeft} y1={padTop + innerH / 2} x2={w - padRight} y2={padTop + innerH / 2} stroke="var(--border)" strokeDasharray="3 3" />
      <line x1={padLeft} y1={padTop + innerH} x2={w - padRight} y2={padTop + innerH} stroke="var(--border)" />
      <text x={2} y={padTop + 4} fontSize="9" fill="var(--muted)">{Math.round(maxVal)}</text>
      <text x={2} y={padTop + innerH / 2 + 3} fontSize="9" fill="var(--muted)">{midVal}</text>
      <text x={2} y={padTop + innerH + 2} fontSize="9" fill="var(--muted)">0</text>

      {data.map((d, i) => {
        const bh = Math.max(2, (d.calories / maxVal) * innerH);
        const x = startX + i * (barW + barGap);
        const y = padTop + innerH - bh;
        const overGoal = d.calories > goal;
        return (
          <rect
            key={d.date}
            x={x}
            y={y}
            width={barW}
            height={bh}
            rx={4}
            fill={overGoal ? "var(--status-low)" : "var(--primary)"}
            opacity={overGoal ? 0.9 : 0.85}
          >
            <title>{`${formatDisplayDate(d.date)}: ${d.calories} kcal`}</title>
          </rect>
        );
      })}
      <line
        x1={padLeft}
        y1={goalY}
        x2={w - padRight}
        y2={goalY}
        stroke="var(--status-ok)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      <rect
        x={w - padRight - 58}
        y={Math.max(2, goalY - 14)}
        width={58}
        height={13}
        rx={4}
        fill="var(--card)"
        fillOpacity={0.92}
      />
      <text x={w - padRight - 4} y={Math.max(11, goalY - 4)} fontSize="9" fontWeight="600" fill="var(--status-ok)" textAnchor="end">
        Goal {Math.round(goal)}
      </text>
      {data.length === 1 ? (
        <text x={startX + barW / 2} y={height - 4} fontSize="10" fill="var(--muted)" textAnchor="middle">
          {formatShortDate(data[0].date)}
        </text>
      ) : (
        <>
          <text x={padLeft} y={height - 4} fontSize="10" fill="var(--muted)">
            {formatShortDate(data[0].date)}
          </text>
          <text x={w - padRight} y={height - 4} fontSize="10" fill="var(--muted)" textAnchor="end">
            {formatShortDate(data[data.length - 1].date)}
          </text>
        </>
      )}
    </svg>
  );
}
