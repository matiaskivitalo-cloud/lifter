import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeNutrientRatios,
  getNutrientStatus,
  scaleNutrients,
  sumNutrients,
} from "../nutrients";
import {
  calculateAdaptiveTDEE,
  calculateEstimated1RM,
  calculateMovingAverage,
  calculateWeeklyMuscleVolume,
} from "../analytics";

describe("Nutrition helpers", () => {
  it("scales nutrients proportionally by grams", () => {
    const per100 = { calories: 200, protein: 25, iron: 2.0 };
    const scaled = scaleNutrients(per100, 150);
    assert.equal(scaled.calories, 300);
    assert.equal(scaled.protein, 37.5);
    assert.equal(scaled.iron, 3);
  });

  it("sums multiple nutrient maps", () => {
    const total = sumNutrients([
      { calories: 300, protein: 20, vitaminD: 5 },
      { calories: 450, protein: 35, vitaminD: 7.5 },
    ]);
    assert.equal(total.calories, 750);
    assert.equal(total.protein, 55);
    assert.equal(total.vitaminD, 12.5);
  });

  it("returns distinct semantic statuses including UL exceeded", () => {
    assert.equal(getNutrientStatus(50, 100, 200), "low");
    assert.equal(getNutrientStatus(80, 100, 200), "approaching");
    assert.equal(getNutrientStatus(110, 100, 200), "met");
    assert.equal(getNutrientStatus(210, 100, 200), "ul_exceeded");
    // UL takes priority even if rdi is 0 (e.g., Caffeine)
    assert.equal(getNutrientStatus(450, 0, 400, "caffeine"), "ul_exceeded");
    assert.equal(getNutrientStatus(180, 0, 400, "caffeine"), "met");
    assert.equal(getNutrientStatus(340, 0, 400, "caffeine"), "approaching");
    // Ceiling nutrients never flag "low" amber even if intake is 0 or a user set a positive rdi
    assert.equal(getNutrientStatus(0, 0, 90, "sugars"), "met");
    assert.equal(getNutrientStatus(5, 20, 28, "saturatedFat"), "met");
    assert.equal(getNutrientStatus(30, 20, 28, "saturatedFat"), "ul_exceeded");
    assert.equal(getNutrientStatus(560, 0, null, "cholesterol"), "met");
  });

  it("computes omega-6:omega-3, sodium:potassium, and calcium:magnesium ratios", () => {
    const ratios = computeNutrientRatios({
      omega6: 8,
      omega3: 2.5,
      sodium: 1800,
      potassium: 3600,
      calcium: 800,
      magnesium: 400,
    });
    assert.equal(ratios[0].value, 3.2);
    assert.equal(ratios[0].status, "optimal");
    assert.equal(ratios[1].value, 0.5);
    assert.equal(ratios[1].status, "optimal");
    assert.equal(ratios[2].value, 2);
    assert.equal(ratios[2].status, "optimal");
  });
});

describe("Workout & biometric analytics", () => {
  it("calculates Epley estimated 1RM", () => {
    assert.equal(calculateEstimated1RM(100, 1), 100);
    assert.equal(calculateEstimated1RM(90, 8), 114);
    assert.equal(calculateEstimated1RM(0, 10), 0);
  });

  it("computes 7-day moving average", () => {
    const avg = calculateMovingAverage(
      [
        { date: "2026-12-01", value: 80 },
        { date: "2026-12-02", value: 82 },
        { date: "2026-12-03", value: 84 },
      ],
      7
    );
    assert.equal(avg[0].avg, 80);
    assert.equal(avg[1].avg, 81);
    assert.equal(avg[2].avg, 82);
  });

  it("computes adaptive TDEE when >= 7 calorie days exist", () => {
    const weights = [
      { date: "2026-12-01", value: 82.0 },
      { date: "2026-12-08", value: 81.5 }, // -0.5 kg over 7 days => -550 kcal/day deficit
    ];
    const calories = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-0${i + 1}`,
      value: 2200,
    }));
    const res = calculateAdaptiveTDEE(weights, calories);
    assert.equal(res.tdee, 2750);
    assert.equal(res.avgIntake, 2200);
    assert.equal(res.weightDeltaKg, -0.5);
  });

  it("returns null adaptive TDEE when insufficient data exists", () => {
    const res = calculateAdaptiveTDEE(
      [{ date: "2026-12-01", value: 82.0 }],
      [{ date: "2026-12-01", value: 2200 }]
    );
    assert.equal(res.tdee, null);
  });

  it("attributes primary (1.0) and secondary (0.5) weekly muscle volume sets", () => {
    const ref = new Date("2026-12-23T12:00:00Z"); // Wednesday
    const volume = calculateWeeklyMuscleVolume(
      [
        {
          status: "completed",
          completedAt: "2026-12-22T18:00:00Z", // Tuesday (same ISO week)
          exercises: [
            {
              exercise: {
                primaryMuscle: "chest",
                secondaryMusclesJson: JSON.stringify(["triceps", "shoulders"]),
              },
              sets: [
                { isCompleted: true },
                { isCompleted: true },
                { isCompleted: true },
                { isCompleted: false },
              ],
            },
          ],
        },
        {
          status: "completed",
          completedAt: "2026-12-10T18:00:00Z", // Earlier week (excluded)
          exercises: [
            {
              exercise: { primaryMuscle: "chest", secondaryMusclesJson: "[]" },
              sets: [{ isCompleted: true }],
            },
          ],
        },
      ],
      ref
    );
    assert.equal(volume.chest, 3);
    assert.equal(volume.triceps, 1.5);
    assert.equal(volume.shoulders, 1.5);
    assert.equal(volume.back, 0);
  });
});
