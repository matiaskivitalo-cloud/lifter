import { z } from "zod";

function optionalNumber(opts: {
  min: number;
  max: number;
  round?: boolean;
  treatZeroAsMissing?: boolean;
}) {
  return z.preprocess((val) => {
    if (val === undefined || val === null) return undefined;
    if (typeof val === "string") {
      const cleaned = val.replace(/[\s\u00A0]+/g, "").replace(",", ".");
      if (cleaned === "") return undefined;
      const lower = cleaned.toLowerCase();
      if (lower === "nan" || lower === "null" || lower === "undefined") {
        return undefined;
      }
      const n = Number(cleaned);
      if (!Number.isFinite(n)) return val;
      if (opts.treatZeroAsMissing && n === 0) return undefined;
      return opts.round ? Math.round(n) : n;
    }
    if (typeof val === "number") {
      if (!Number.isFinite(val)) return undefined;
      if (opts.treatZeroAsMissing && val === 0) return undefined;
      return opts.round ? Math.round(val) : val;
    }
    return val;
  }, z.number().min(opts.min).max(opts.max).optional());
}

const optionalIsoDate = z.preprocess((val) => {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string") {
    const s = val.trim();
    if (s === "") return undefined;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return s;
  }
  return val;
}, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional());

export const healthSyncPayloadSchema = z.object({
  date: optionalIsoDate,
  steps: optionalNumber({ min: 0, max: 200000, round: true }),
  activeKcal: optionalNumber({ min: 0, max: 15000 }),
  basalKcal: optionalNumber({ min: 0, max: 10000 }),
  totalKcal: optionalNumber({ min: 0, max: 20000 }),
  sleepMinutes: optionalNumber({
    min: 1,
    max: 1440,
    round: true,
    treatZeroAsMissing: true,
  }),
  restingHr: optionalNumber({
    min: 25,
    max: 220,
    round: true,
    treatZeroAsMissing: true,
  }),
  weightKg: optionalNumber({
    min: 20,
    max: 350,
    treatZeroAsMissing: true,
  }),
});

export function parseHealthSyncPayload(body: unknown) {
  return healthSyncPayloadSchema.safeParse(body);
}
