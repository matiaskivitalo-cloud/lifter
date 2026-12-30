import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyQuickLogTotals,
  computeNutrientRatios,
  defaultSupplementLogStep,
  formatDisplayDate,
  formatShortDate,
  getNutrientStatus,
  normalizeSearchText,
  rebalanceMacroGoals,
  recomputeForLocks,
  scaleNutrients,
  sumNutrients,
} from "../nutrients";
import {
  buildMonthCalendar,
  calculateAdaptiveTDEE,
  calculateEstimated1RM,
  calculateMovingAverage,
  calculateTrackingStreak,
  calculateWeeklyMuscleVolume,
  resolveGoalForDate,
} from "../analytics";
import {
  mapMatvaretabellenFood,
  mapOffNutriments,
  mapSKaupatNutrients,
  parseSKaupatHtml,
  translateFinnishFoodQuery,
} from "../food-apis";
import { healthSyncPayloadSchema } from "../health-sync";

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

  it("auto-fills remaining carbs when fat, calories, and protein are locked", () => {
    const res = recomputeForLocks(
      { calories: 3000, protein: 150, carbs: 290, fat: 55 },
      { calories: true, protein: true, carbs: false, fat: true }
    );
    assert.equal(res.autoField, "carbs");
    assert.equal(res.goals.carbs, 476); // (3000 - 600 - 495) / 4 = 476.25 -> 476
    assert.equal(res.overflowKcal, 0);
  });

  it("auto-fills fat when calories, protein, and carbs are locked", () => {
    const res = rebalanceMacroGoals(
      { calories: 2400, protein: 180, carbs: 200, fat: 70 },
      "carbs",
      250,
      { calories: true, protein: true, carbs: true, fat: false }
    );
    assert.equal(res.autoField, "fat");
    assert.equal(res.goals.fat, 76); // (2400 - 720 - 1000) / 9 = 75.56 -> 76
    assert.equal(res.overflowKcal, 0);
  });

  it("auto-fills calories when all three macros are locked", () => {
    const res = rebalanceMacroGoals(
      { calories: 2600, protein: 180, carbs: 280, fat: 60 },
      "fat",
      65,
      { calories: false, protein: true, carbs: true, fat: true }
    );
    assert.equal(res.autoField, "calories");
    assert.equal(res.goals.calories, 2425); // 720 + 1120 + 585
    assert.equal(res.overflowKcal, 0);
  });

  it("clamps remaining macro to 0 and reports overflow when locked macros exceed calories", () => {
    const res = recomputeForLocks(
      { calories: 1500, protein: 300, carbs: 100, fat: 100 },
      { calories: true, protein: true, carbs: false, fat: true }
    );
    assert.equal(res.autoField, "carbs");
    assert.equal(res.goals.carbs, 0);
    assert.equal(res.overflowKcal, 600); // 1200 + 900 - 1500
  });

  it("normalizes Finnish umlauts for accent-insensitive search", () => {
    assert.equal(normalizeSearchText("Ruisleipä"), "ruisleipa");
    assert.equal(normalizeSearchText("Oliiviöljy"), "oliivioljy");
    assert.equal(normalizeSearchText("Saksanpähkinä"), "saksanpahkina");
    assert.ok(normalizeSearchText("Rye Bread / Ruisleipä").includes(normalizeSearchText("ruisleipa")));
    assert.ok(normalizeSearchText("Rye Bread / Ruisleipä").includes(normalizeSearchText("Ruisleipä")));
  });

  it("formats ISO dates as DD MM YYYY and DD MM", () => {
    assert.equal(formatDisplayDate("2026-12-23"), "23 12 2026");
    assert.equal(formatDisplayDate("2026-01-05T14:30:00.000Z"), "05 01 2026");
    assert.equal(formatShortDate("2026-12-23"), "23 12");
  });

  it("folds custom supplement micronutrient contributions into daily totals", () => {
    const { totals, loggedWaterMl } = applyQuickLogTotals(
      { vitaminD: 12, magnesium: 100, water: 400 },
      [
        { nutrientKey: "custom_vitd", amount: 1 },
        { nutrientKey: "custom_zma", amount: 2 },
        { nutrientKey: "custom_drink", amount: 1 },
      ],
      {
        custom_vitd: { vitaminD: 50, custom_vitd: 99 }, // self-key ignored
        custom_zma: { magnesium: 150, zinc: 7.5, vitaminB6: 2.5 },
        custom_drink: { water: 250, sodium: 500 },
      }
    );
    assert.equal(totals.custom_vitd, 1);
    assert.equal(totals.vitaminD, 62);
    assert.equal(totals.custom_zma, 2);
    assert.equal(totals.magnesium, 400);
    assert.equal(totals.zinc, 15);
    assert.equal(totals.vitaminB6, 5);
    assert.equal(totals.sodium, 500);
    assert.equal(totals.water, 650);
    assert.equal(loggedWaterMl, 250);
    assert.equal(defaultSupplementLogStep("capsule", 2), 1);
    assert.equal(defaultSupplementLogStep("g", 5), 5);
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

  it("resolves dated goal snapshots so changes only apply forward", () => {
    const history = [
      { effectiveDate: "1970-01-01", calorieGoal: 2900 },
      { effectiveDate: "2026-11-11", calorieGoal: 2400 },
      { effectiveDate: "2026-12-26", calorieGoal: 3000 },
    ];
    const fallback = { effectiveDate: "2026-12-26", calorieGoal: 3000 };
    assert.equal(resolveGoalForDate("2026-10-01", history, fallback).calorieGoal, 2900);
    assert.equal(resolveGoalForDate("2026-11-10", history, fallback).calorieGoal, 2900);
    assert.equal(resolveGoalForDate("2026-11-11", history, fallback).calorieGoal, 2400);
    assert.equal(resolveGoalForDate("2026-12-25", history, fallback).calorieGoal, 2400);
    assert.equal(resolveGoalForDate("2026-12-26", history, fallback).calorieGoal, 3000);
    assert.equal(resolveGoalForDate("2027-01-05", history, fallback).calorieGoal, 3000);
    assert.equal(resolveGoalForDate("2026-12-26", [], fallback).calorieGoal, 3000);
  });

  it("calculates consecutive tracking streak with live grace through yesterday", () => {
    // Consecutive through today
    assert.deepEqual(
      calculateTrackingStreak(
        ["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"],
        "2026-12-26"
      ),
      { current: 5, best: 5, trackedToday: true }
    );

    // Not logged today yet, streak stays alive from yesterday
    assert.deepEqual(
      calculateTrackingStreak(
        ["2026-12-23", "2026-12-24", "2026-12-25"],
        "2026-12-26"
      ),
      { current: 3, best: 3, trackedToday: false }
    );

    // Gap before yesterday resets current, preserves historical best
    assert.deepEqual(
      calculateTrackingStreak(
        ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-20"],
        "2026-12-26"
      ),
      { current: 0, best: 4, trackedToday: false }
    );

    // Duplicates and future dates ignored safely
    assert.deepEqual(
      calculateTrackingStreak(
        ["2026-12-25", "2026-12-25", "2026-12-26", "2026-12-27"],
        "2026-12-26"
      ),
      { current: 2, best: 2, trackedToday: true }
    );
  });

  it("builds Monday-first month calendar grids accurately", () => {
    const dec2026 = buildMonthCalendar(2026, 11); // Dec 1, 2026 is Tuesday
    assert.equal(dec2026.leadingBlanks, 1);
    assert.equal(dec2026.days.length, 31);
    assert.equal(dec2026.days[0].iso, "2026-12-01");
    assert.equal(dec2026.days[30].iso, "2026-12-31");

    const nov2026 = buildMonthCalendar(2026, 10); // Nov 1, 2026 is Sunday
    assert.equal(nov2026.leadingBlanks, 6);
    assert.equal(nov2026.days.length, 30);

    const feb2024 = buildMonthCalendar(2024, 1); // leap year
    assert.equal(feb2024.days.length, 29);
  });
});

describe("Open Food Facts nutrient mapping", () => {
  it("scales small OFF gram values to mg/µg without pre-rounding loss", () => {
    const mapped = mapOffNutriments({
      "vitamin-d_100g": 1e-6,
      "vitamin-a_100g": 0.0004,
      "vitamin-b12_100g": 5e-7,
      "vitamin-b3_100g": 0.0042,
      "folates_100g": 0.000056,
      iron_100g: 0.0051,
      zinc_100g: 0.0032,
      iodine_100g: 2.25e-5,
      sodium_100g: 0.004,
      cholesterol_100g: 0.015,
    });
    assert.equal(mapped.vitaminD, 1);
    assert.equal(mapped.vitaminA, 400);
    assert.equal(mapped.vitaminB12, 0.5);
    assert.equal(mapped.vitaminB3, 4.2);
    assert.equal(mapped.vitaminB9, 56);
    assert.equal(mapped.iron, 5.1);
    assert.equal(mapped.zinc, 3.2);
    assert.equal(mapped.iodine, 22.5);
    assert.equal(mapped.sodium, 4);
    assert.equal(mapped.cholesterol, 15);
  });

  it("falls back to energy-kj_100g when energy-kcal_100g contradicts Atwater macros", () => {
    const mapped = mapOffNutriments({
      "energy-kcal_100g": 543.08,
      "energy-kj_100g": 1504.1,
      proteins_100g: 8.2,
      carbohydrates_100g: 77.5,
      fat_100g: 0.8,
      fiber_100g: 1.8,
    });
    assert.equal(mapped.calories, 359.5);
  });

  it("omits zero-valued optional vitamin/mineral placeholders", () => {
    const mapped = mapOffNutriments({
      "energy-kcal_100g": 176,
      proteins_100g: 20,
      carbohydrates_100g: 0,
      fat_100g: 10,
      "vitamin-d_100g": 0,
      iron_100g: 0,
      zinc_100g: 0,
      calcium_100g: 0,
    });
    assert.equal(mapped.vitaminD, undefined);
    assert.equal(mapped.iron, undefined);
    assert.equal(mapped.zinc, undefined);
    assert.equal(mapped.calcium, undefined);
    assert.equal(mapped.protein, 20);
  });
});

describe("Apple Health / Garmin sync payload parsing", () => {
  it("ignores empty strings, whitespace, null, and zero on optional missing fields", () => {
    const res = healthSyncPayloadSchema.safeParse({
      date: "",
      steps: "  ",
      activeKcal: null,
      basalKcal: "",
      sleepMinutes: 0,
      restingHr: "",
      weightKg: "",
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.date, undefined);
      assert.equal(res.data.steps, undefined);
      assert.equal(res.data.activeKcal, undefined);
      assert.equal(res.data.basalKcal, undefined);
      assert.equal(res.data.sleepMinutes, undefined);
      assert.equal(res.data.restingHr, undefined);
      assert.equal(res.data.weightKg, undefined);
    }
  });

  it("handles decimal commas, thousand spaces, floats, and full ISO timestamps", () => {
    const res = healthSyncPayloadSchema.safeParse({
      date: "2026-12-26T22:50:00+02:00",
      steps: "10 240.6",
      activeKcal: "610,5",
      basalKcal: "1 820",
      sleepMinutes: 438.7,
      restingHr: "52.4",
      weightKg: "82,4",
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.date, "2026-12-26");
      assert.equal(res.data.steps, 10241);
      assert.equal(res.data.activeKcal, 610.5);
      assert.equal(res.data.basalKcal, 1820);
      assert.equal(res.data.sleepMinutes, 439);
      assert.equal(res.data.restingHr, 52);
      assert.equal(res.data.weightKg, 82.4);
    }
  });

  it("rejects truly out-of-range numbers", () => {
    assert.equal(healthSyncPayloadSchema.safeParse({ weightKg: 5 }).success, false);
    assert.equal(healthSyncPayloadSchema.safeParse({ restingHr: 5 }).success, false);
  });
});

describe("Nordic DB (Matvaretabellen) & Finnish translation", () => {
  it("maps Matvaretabellen macros, micros, serving portion, and NaCl fallback", () => {
    const food = mapMatvaretabellenFood({
      foodId: "04.220",
      foodName: "Salmon, farmed, raw",
      calories: { quantity: 223, unit: "kcal" },
      portions: [
        { portionName: "fillet", quantity: 125, unit: "g" },
      ],
      constituents: [
        { nutrientId: "Protein", quantity: 20.1, unit: "g" },
        { nutrientId: "Karbo", quantity: 0, unit: "g" },
        { nutrientId: "Fett", quantity: 15.8, unit: "g" },
        { nutrientId: "Mettet", quantity: 2.5, unit: "g" },
        { nutrientId: "Omega-3", quantity: 2.3, unit: "g" },
        { nutrientId: "Omega-6", quantity: 2.54, unit: "g" },
        { nutrientId: "Vann", quantity: 62.5, unit: "g" },
        { nutrientId: "Vit D", quantity: 7, unit: "µg" },
        { nutrientId: "Vit B12", quantity: 5.3, unit: "µg" },
        { nutrientId: "Vit E", quantity: 2.1, unit: "mg-ATE" },
        { nutrientId: "Se", quantity: 19, unit: "µg" },
        { nutrientId: "I", quantity: 12, unit: "µg" },
        { nutrientId: "NaCl", quantity: 0.1, unit: "g" },
        { nutrientId: "Fe", quantity: 0, unit: "mg" },
      ],
    });
    assert.ok(food);
    assert.equal(food.externalId, "nordic:04.220");
    assert.equal(food.source, "nordic");
    assert.equal(food.servingSizeG, 125);
    assert.equal(food.servingLabel, "fillet (125g)");
    assert.equal(food.nutrientsPer100g.calories, 223);
    assert.equal(food.nutrientsPer100g.protein, 20.1);
    assert.equal(food.nutrientsPer100g.carbs, 0);
    assert.equal(food.nutrientsPer100g.omega3, 2.3);
    assert.equal(food.nutrientsPer100g.omega6, 2.54);
    assert.equal(food.nutrientsPer100g.water, 62.5);
    assert.equal(food.nutrientsPer100g.vitaminD, 7);
    assert.equal(food.nutrientsPer100g.vitaminB12, 5.3);
    assert.equal(food.nutrientsPer100g.vitaminE, 2.1);
    assert.equal(food.nutrientsPer100g.selenium, 19);
    assert.equal(food.nutrientsPer100g.iodine, 12);
    assert.equal(food.nutrientsPer100g.sodium, 39.34);
    assert.equal(food.nutrientsPer100g.iron, undefined);
  });

  it("translates common Finnish food terms to English Nordic equivalents", () => {
    assert.ok(translateFinnishFoodQuery("lohi").includes("salmon"));
    assert.ok(translateFinnishFoodQuery("kananmuna").includes("egg"));
    assert.ok(translateFinnishFoodQuery("ruisleipä").includes("rye bread"));
    assert.ok(translateFinnishFoodQuery("maitorahka").includes("quark"));
  });
});

describe("S-Kaupat nutrition parsing", () => {
  it("parses decimal commas, NBSP in kJ/kcal, fortified vitamins, and Natrium priority", () => {
    const mapped = mapSKaupatNutrients([
      {
        referenceQuantity: "100\u00A0g",
        nutrients: [
          { name: "Energia", value: "1\u00A0181,1 kJ / 287,7 kcal" },
          { name: "Rasvaa", value: "10,1 g" },
          { name: "- josta tyydyttyneitä rasvoja", value: "6 g" },
          { name: "Hiilihydraattia", value: "40,1 g" },
          { name: "- josta sokereita", value: "27,7 g" },
          { name: "Proteiinia", value: "4,8 g" },
          { name: "Ravintokuitua", value: "1,5 g" },
          { name: "Suola", value: "0,50 g" },
          { name: "Natrium", value: "180 mg" },
          { name: "Kalsium", value: "120 mg" },
          { name: "Jodi", value: "16 µg" },
          { name: "Riboflaviini", value: "0,2 mg" },
          { name: "B12-vitamiini", value: "0,4 µg" },
          { name: "D-vitamiini", value: "1 µg" },
        ],
      },
    ]);
    assert.equal(mapped.calories, 287.7);
    assert.equal(mapped.fat, 10.1);
    assert.equal(mapped.saturatedFat, 6);
    assert.equal(mapped.carbs, 40.1);
    assert.equal(mapped.sugars, 27.7);
    assert.equal(mapped.protein, 4.8);
    assert.equal(mapped.fiber, 1.5);
    assert.equal(mapped.sodium, 180);
    assert.equal(mapped.calcium, 120);
    assert.equal(mapped.iodine, 16);
    assert.equal(mapped.vitaminB2, 0.2);
    assert.equal(mapped.vitaminB12, 0.4);
    assert.equal(mapped.vitaminB1, undefined);
    assert.equal(mapped.vitaminD, 1);
  });

  it("scales non-100g reference quantities and extracts product from __NEXT_DATA__", () => {
    const scaled = mapSKaupatNutrients([
      {
        referenceQuantity: "50 g",
        nutrients: [
          { name: "Energia", value: "150 kcal" },
          { name: "Proteiinia", value: "12 g" },
          { name: "Suola", value: "0,5 g" },
        ],
      },
    ]);
    assert.equal(scaled.calories, 300);
    assert.equal(scaled.protein, 24);
    assert.equal(scaled.sodium, 393.4);

    const nextData = {
      props: {
        pageProps: {
          apolloState: {
            "Product:6413300015058": {
              ean: "6413300015058",
              name: "Arla Luomu 1 L rasvaton maito",
              brandName: "Arla Luomu",
              productDetails: {
                nutrients: [
                  {
                    referenceQuantity: "100 g",
                    nutrients: [
                      { name: "Energia", value: "140 kJ / 33 kcal" },
                      { name: "Proteiinia", value: "3,5 g" },
                      { name: "D-vitamiini", value: "1 µg" },
                    ],
                  },
                ],
              },
            },
          },
        },
      },
    };
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;
    const parsed = parseSKaupatHtml(html, "6413300015058");
    assert.ok(parsed);
    assert.equal(parsed.source, "skaupat");
    assert.equal(parsed.brand, "Arla Luomu");
    assert.equal(parsed.nutrientsPer100g.calories, 33);
    assert.equal(parsed.nutrientsPer100g.protein, 3.5);
    assert.equal(parsed.nutrientsPer100g.vitaminD, 1);
  });
});
