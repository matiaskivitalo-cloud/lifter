import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeDateTicks, computeNiceYAxis } from "../chart-axes";

function buildDailyDates(startIso: string, count: number): string[] {
  const [y, m, d] = startIso.split("-").map(Number);
  const start = Date.UTC(y, m - 1, d);
  return Array.from({ length: count }, (_, i) => {
    const dt = new Date(start + i * 86400000);
    return dt.toISOString().slice(0, 10);
  });
}

describe("chart-axes helpers", () => {
  it("produces 500 kcal steps for standard Calories range", () => {
    const axis = computeNiceYAxis(0, 3150, {
      zeroBased: true,
      preferredStep: 500,
      maxTicks: 8,
    });
    assert.deepEqual(axis.ticks, [0, 500, 1000, 1500, 2000, 2500, 3000, 3500]);
    assert.equal(axis.step, 500);
  });

  it("steps cleanly to 1000 kcal when max exceeds preferredStep tick budget", () => {
    const axis = computeNiceYAxis(0, 4200, {
      zeroBased: true,
      preferredStep: 500,
      maxTicks: 8,
    });
    assert.deepEqual(axis.ticks, [0, 1000, 2000, 3000, 4000, 5000]);
    assert.equal(axis.step, 1000);
  });

  it("produces clean 2500-step ticks for Steps", () => {
    const axis = computeNiceYAxis(0, 13800, {
      zeroBased: true,
      maxTicks: 7,
    });
    assert.deepEqual(axis.ticks, [0, 2500, 5000, 7500, 10000, 12500, 15000]);
  });

  it("produces clean integer ticks for Weight", () => {
    const axis = computeNiceYAxis(80.3, 83.9, {
      zeroBased: false,
      maxTicks: 6,
    });
    assert.deepEqual(axis.ticks, [80, 81, 82, 83, 84]);
  });

  it("produces hourly ticks for Sleep with preferredStep 1", () => {
    const axis = computeNiceYAxis(5.8, 8.9, {
      zeroBased: false,
      preferredStep: 1,
      maxTicks: 7,
    });
    assert.deepEqual(axis.ticks, [5, 6, 7, 8, 9]);
  });

  it("highlights 1st-of-month dates on a 90-day daily range without collision", () => {
    const dates = buildDailyDates("2026-09-28", 90);
    const padL = 44;
    const rightX = 388;
    const xs = dates.map((_, i) => padL + (i / (dates.length - 1)) * (rightX - padL));
    const ticks = computeDateTicks(dates, xs, { padL, rightX });

    const labeled = ticks.filter((t) => t.showLabel).map((t) => ({
      label: t.label,
      isMonthStart: t.isMonthStart,
    }));

    assert.deepEqual(labeled, [
      { label: "01 10", isMonthStart: true },
      { label: "01 11", isMonthStart: true },
      { label: "01 12", isMonthStart: true },
      { label: "26 12", isMonthStart: false },
    ]);
  });

  it("interpolates 1st-of-month ticks for sparse strength workout dates", () => {
    const dates = ["2026-09-29", "2026-10-05", "2026-11-03", "2026-12-04"];
    const padL = 44;
    const rightX = 326;
    const xs = dates.map((_, i) => padL + (i / (dates.length - 1)) * (rightX - padL));
    const ticks = computeDateTicks(dates, xs, { padL, rightX });

    const monthLabels = ticks
      .filter((t) => t.isMonthStart && t.showLabel)
      .map((t) => t.label);
    assert.deepEqual(monthLabels, ["01 10", "01 11", "01 12"]);
  });

  it("falls back cleanly to non-month-start labels on a short intra-month range", () => {
    const dates = buildDailyDates("2026-12-10", 9);
    const padL = 44;
    const rightX = 388;
    const xs = dates.map((_, i) => padL + (i / (dates.length - 1)) * (rightX - padL));
    const ticks = computeDateTicks(dates, xs, { padL, rightX });

    assert.ok(ticks.length >= 2);
    assert.equal(ticks.some((t) => t.isMonthStart), false);
    assert.equal(ticks[0].label, "10 12");
    assert.equal(ticks[ticks.length - 1].label, "18 12");
  });
});
