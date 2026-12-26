import { formatShortDate } from "@/lib/nutrients";

export interface NiceYAxis {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

function roundClean(v: number): number {
  const r = Math.round(v * 1e6) / 1e6;
  return Object.is(r, -0) ? 0 : r;
}

export function computeNiceYAxis(
  rawMinInput: number,
  rawMaxInput: number,
  opts?: {
    zeroBased?: boolean;
    preferredStep?: number;
    maxTicks?: number;
    minTicks?: number;
  }
): NiceYAxis {
  const zeroBased = opts?.zeroBased ?? false;
  const minTicks = opts?.minTicks ?? 4;
  const maxTicks = opts?.maxTicks ?? 7;

  let rawMin = Number.isFinite(rawMinInput) ? rawMinInput : 0;
  let rawMax = Number.isFinite(rawMaxInput) ? rawMaxInput : 10;

  if (zeroBased) {
    rawMin = 0;
  }

  if (rawMax <= rawMin) {
    if (zeroBased) {
      rawMin = 0;
      rawMax = rawMax > 0 ? rawMax : 10;
    } else {
      const pad = Math.max(1, Math.abs(rawMax) * 0.05);
      rawMin = rawMin - pad;
      rawMax = rawMax + pad;
    }
  }

  const buildForStep = (step: number): NiceYAxis => {
    let lo = zeroBased ? 0 : Math.floor(rawMin / step) * step;
    if (!zeroBased && rawMin >= 0 && lo < 0) lo = 0;
    let hi = Math.ceil(rawMax / step) * step;
    if (hi <= lo) hi = lo + step;

    const ticks: number[] = [];
    const maxLoop = 200;
    for (let i = 0; i <= maxLoop; i++) {
      const v = roundClean(lo + i * step);
      if (v > hi + step * 1e-6) break;
      ticks.push(v);
    }
    return {
      min: roundClean(lo),
      max: roundClean(hi),
      step: roundClean(step),
      ticks,
    };
  };

  if (opts?.preferredStep && opts.preferredStep > 0) {
    const preferred = buildForStep(opts.preferredStep);
    if (preferred.ticks.length >= 3 && preferred.ticks.length <= maxTicks) {
      return preferred;
    }
  }

  const span = Math.max(rawMax - rawMin, 1e-6);
  const baseExp = Math.floor(Math.log10(span));
  const bases = [1, 2, 2.5, 5];

  const candidates: NiceYAxis[] = [];
  for (let exp = baseExp - 2; exp <= baseExp + 1; exp++) {
    const mag = Math.pow(10, exp);
    for (const b of bases) {
      const step = roundClean(b * mag);
      if (step <= 0) continue;
      candidates.push(buildForStep(step));
    }
  }

  // Sort ascending by step size
  candidates.sort((a, b) => a.step - b.step);

  const ideal = candidates.find(
    (c) => c.ticks.length >= minTicks && c.ticks.length <= maxTicks
  );
  if (ideal) return ideal;

  const withinMax = candidates.find((c) => c.ticks.length <= maxTicks);
  if (withinMax) return withinMax;

  // Fallback: closest to maxTicks
  return candidates.reduce((best, curr) =>
    Math.abs(curr.ticks.length - maxTicks) < Math.abs(best.ticks.length - maxTicks)
      ? curr
      : best
  );
}

export interface DateAxisTick {
  date: string;
  label: string;
  x: number;
  isMonthStart: boolean;
  showLabel: boolean;
  anchor: "start" | "middle" | "end";
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const m = ISO_DATE_RE.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
}

function isoToUtcDay(iso: string): number {
  const p = parseIsoDate(iso);
  if (!p) return NaN;
  return Date.UTC(p.year, p.month - 1, p.day) / 86400000;
}

function formatMonthStartIso(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function computeDateTicks(
  dates: string[],
  xs: number[],
  opts: { padL: number; rightX: number; minLabelGap?: number }
): DateAxisTick[] {
  const { padL, rightX } = opts;
  const minLabelGap = opts.minLabelGap ?? 40;
  const n = Math.min(dates.length, xs.length);
  if (n === 0) return [];

  if (n === 1) {
    return [
      {
        date: dates[0],
        label: formatShortDate(dates[0]),
        x: xs[0],
        isMonthStart: dates[0].endsWith("-01"),
        showLabel: true,
        anchor: "middle",
      },
    ];
  }

  const anchorFor = (x: number): "start" | "middle" | "end" => {
    if (x <= padL + 16) return "start";
    if (x >= rightX - 16) return "end";
    return "middle";
  };

  const firstParsed = parseIsoDate(dates[0]);
  const lastParsed = parseIsoDate(dates[n - 1]);

  // Fallback for non-ISO date labels
  if (!firstParsed || !lastParsed || dates[0] > dates[n - 1]) {
    const result: DateAxisTick[] = [
      {
        date: dates[0],
        label: formatShortDate(dates[0]),
        x: xs[0],
        isMonthStart: false,
        showLabel: true,
        anchor: "start",
      },
    ];
    if (n >= 5) {
      const midIdx = Math.floor(n / 2);
      if (Math.abs(xs[midIdx] - xs[0]) >= minLabelGap && Math.abs(xs[n - 1] - xs[midIdx]) >= minLabelGap) {
        result.push({
          date: dates[midIdx],
          label: formatShortDate(dates[midIdx]),
          x: xs[midIdx],
          isMonthStart: false,
          showLabel: true,
          anchor: "middle",
        });
      }
    }
    if (Math.abs(xs[n - 1] - xs[0]) >= minLabelGap) {
      result.push({
        date: dates[n - 1],
        label: formatShortDate(dates[n - 1]),
        x: xs[n - 1],
        isMonthStart: false,
        showLabel: true,
        anchor: "end",
      });
    }
    return result;
  }

  // 1. Find all 1st-of-month dates within [dates[0], dates[n - 1]]
  const monthTicks: DateAxisTick[] = [];
  let y = firstParsed.year;
  let m = firstParsed.month;
  const endY = lastParsed.year;
  const endM = lastParsed.month;

  while (y < endY || (y === endY && m <= endM)) {
    const mIso = formatMonthStartIso(y, m);
    if (mIso >= dates[0] && mIso <= dates[n - 1]) {
      let x: number | null = null;
      const exactIdx = dates.slice(0, n).indexOf(mIso);
      if (exactIdx !== -1) {
        x = xs[exactIdx];
      } else {
        const mDay = isoToUtcDay(mIso);
        for (let i = 1; i < n; i++) {
          if (dates[i - 1] < mIso && mIso < dates[i]) {
            const d0 = isoToUtcDay(dates[i - 1]);
            const d1 = isoToUtcDay(dates[i]);
            const ratio = (mDay - d0) / Math.max(1, d1 - d0);
            x = xs[i - 1] + ratio * (xs[i] - xs[i - 1]);
            break;
          }
        }
      }

      if (x !== null && Number.isFinite(x)) {
        monthTicks.push({
          date: mIso,
          label: formatShortDate(mIso),
          x,
          isMonthStart: true,
          showLabel: false,
          anchor: anchorFor(x),
        });
      }
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  // Priority 1: greedily label month starts
  const labeledXs: number[] = [];
  const monthGap = minLabelGap - 4;
  for (const mt of monthTicks) {
    if (labeledXs.length === 0 || Math.abs(mt.x - labeledXs[labeledXs.length - 1]) >= monthGap) {
      mt.showLabel = true;
      labeledXs.push(mt.x);
    }
  }

  const ticks: DateAxisTick[] = [...monthTicks];
  const clearsLabeled = (x: number, gap = minLabelGap) =>
    labeledXs.every((lx) => Math.abs(x - lx) >= gap);

  // Priority 2: edge dates if not already month starts and not colliding
  const edgeIndices = [0, n - 1];
  for (const idx of edgeIndices) {
    const edgeDate = dates[idx];
    const edgeX = xs[idx];
    if (edgeDate.endsWith("-01")) continue;
    if (clearsLabeled(edgeX)) {
      ticks.push({
        date: edgeDate,
        label: formatShortDate(edgeDate),
        x: edgeX,
        isMonthStart: false,
        showLabel: true,
        anchor: anchorFor(edgeX),
      });
      labeledXs.push(edgeX);
    }
  }

  // Priority 3: midpoint fallback for short intra-month ranges or very wide gaps
  const sortedLabeledXs = [...labeledXs].sort((a, b) => a - b);
  let hasWideGap = false;
  for (let i = 1; i < sortedLabeledXs.length; i++) {
    if (sortedLabeledXs[i] - sortedLabeledXs[i - 1] > 155) {
      hasWideGap = true;
      break;
    }
  }
  if ((labeledXs.length < 2 || hasWideGap) && n >= 5) {
    const midIdx = Math.floor(n / 2);
    const midX = xs[midIdx];
    const midDate = dates[midIdx];
    if (!midDate.endsWith("-01") && clearsLabeled(midX)) {
      ticks.push({
        date: midDate,
        label: formatShortDate(midDate),
        x: midX,
        isMonthStart: false,
        showLabel: true,
        anchor: "middle",
      });
    }
  }

  ticks.sort((a, b) => a.x - b.x);
  return ticks;
}

export function computeRollingTrend(values: number[], windowSize?: number): number[] {
  if (values.length === 0) return [];
  const win = windowSize ?? (values.length > 14 ? 7 : 3);
  return values.map((_, i) => {
    const start = Math.max(0, i - win + 1);
    const slice = values.slice(start, i + 1);
    const avg = slice.reduce((a, b) => a + b, 0) / slice.length;
    return Math.round(avg * 100) / 100;
  });
}

export function buildSteppedBandPolygon(
  xs: number[],
  goals: number[],
  tolerance: number,
  toY: (v: number) => number,
  rightEdgeX?: number
): string {
  const n = Math.min(xs.length, goals.length);
  if (n === 0) return "";

  if (n === 1) {
    const x0 = xs[0] - 8;
    const x1 = xs[0] + 8;
    const yTop = toY(goals[0] + tolerance).toFixed(1);
    const yBot = toY(goals[0] - tolerance).toFixed(1);
    return `${x0.toFixed(1)},${yTop} ${x1.toFixed(1)},${yTop} ${x1.toFixed(1)},${yBot} ${x0.toFixed(1)},${yBot}`;
  }

  const endX = rightEdgeX ?? xs[n - 1];
  const upper: string[] = [`${xs[0].toFixed(1)},${toY(goals[0] + tolerance).toFixed(1)}`];
  for (let i = 1; i < n; i++) {
    if (goals[i] !== goals[i - 1]) {
      upper.push(`${xs[i].toFixed(1)},${toY(goals[i - 1] + tolerance).toFixed(1)}`);
      upper.push(`${xs[i].toFixed(1)},${toY(goals[i] + tolerance).toFixed(1)}`);
    }
  }
  upper.push(`${endX.toFixed(1)},${toY(goals[n - 1] + tolerance).toFixed(1)}`);

  const lower: string[] = [`${endX.toFixed(1)},${toY(goals[n - 1] - tolerance).toFixed(1)}`];
  for (let i = n - 1; i >= 1; i--) {
    if (goals[i] !== goals[i - 1]) {
      lower.push(`${xs[i].toFixed(1)},${toY(goals[i] - tolerance).toFixed(1)}`);
      lower.push(`${xs[i].toFixed(1)},${toY(goals[i - 1] - tolerance).toFixed(1)}`);
    }
  }
  lower.push(`${xs[0].toFixed(1)},${toY(goals[0] - tolerance).toFixed(1)}`);

  return [...upper, ...lower].join(" ");
}

export function buildSteppedLinePath(
  xs: number[],
  goals: number[],
  toY: (v: number) => number,
  rightEdgeX?: number
): string {
  const n = Math.min(xs.length, goals.length);
  if (n === 0) return "";
  if (n === 1) {
    const y = toY(goals[0]).toFixed(1);
    return `M ${(xs[0] - 8).toFixed(1)} ${y} H ${(xs[0] + 8).toFixed(1)}`;
  }

  const endX = rightEdgeX ?? xs[n - 1];
  let prevY = toY(goals[0]);
  let d = `M ${xs[0].toFixed(1)} ${prevY.toFixed(1)}`;
  for (let i = 1; i < n; i++) {
    const y = toY(goals[i]);
    if (Math.abs(y - prevY) > 0.1) {
      d += ` H ${xs[i].toFixed(1)} V ${y.toFixed(1)}`;
      prevY = y;
    }
  }
  d += ` H ${endX.toFixed(1)}`;
  return d;
}
