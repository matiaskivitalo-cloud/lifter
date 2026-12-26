export type NutrientCategory =
  | "macro"
  | "fat"
  | "vitamin"
  | "mineral"
  | "amino"
  | "other"
  | "custom";

export interface NutrientDefinition {
  key: string;
  name: string;
  category: NutrientCategory;
  unit: string;
  rdi: number;
  upperLimit: number | null;
  sortOrder: number;
}

export type NutrientMap = Record<string, number>;

export type NutrientStatus = "ul_exceeded" | "met" | "approaching" | "low";

export interface NutrientRatioResult {
  key: string;
  label: string;
  value: number | null;
  formatted: string;
  optimalLabel: string;
  status: "optimal" | "warn" | "no_data";
  description: string;
}

/**
 * Nutrients treated as upper-bound ceilings rather than minimum targets.
 * Low intake is desirable (never flagged Amber "Low").
 */
export const CEILING_NUTRIENT_KEYS = new Set<string>([
  "saturatedFat",
  "sugars",
  "transFat",
  "cholesterol",
  "caffeine",
]);

/**
 * Evidence-based clarifications for EFSA/NNR Upper Limits (ULs) that apply
 * primarily to supplemental intake rather than whole foods.
 */
export const UL_CONTEXT_NOTES: Record<string, string> = {
  vitaminA: "3,000 µg/day UL applies to preformed retinol (supplements/liver), not plant beta-carotene.",
  omega3: "EFSA 5 g/day upper limit applies to supplemental EPA+DHA, not whole fish.",
  vitaminB9: "1,000 µg/day UL applies to synthetic folic acid supplements, not food folate.",
  magnesium: "Supplemental magnesium salts have lower GI tolerance than food magnesium.",
  vitaminB3: "900 mg/day reflects nicotinamide; nicotinic acid flushing UL is 35 mg/day.",
  cholesterol: "NNR 2023 sets no numeric dietary cholesterol upper limit.",
  saturatedFat: "Keep low for cardiovascular health; UL shown as daily ceiling.",
  sugars: "Keep added/free sugars low; UL shown as daily ceiling.",
  caffeine: "EFSA advises ≤ 400 mg/day total caffeine for healthy adults.",
};

/**
 * EU / Nordic Nutrition Recommendations (NNR 2023) & EFSA Upper Limits (adult reference).
 * Every target is editable inside LIFTER Settings.
 */
export const NUTRIENT_CATALOG: NutrientDefinition[] = [
  // Macros
  { key: "calories", name: "Calories", category: "macro", unit: "kcal", rdi: 2600, upperLimit: null, sortOrder: 1 },
  { key: "protein", name: "Protein", category: "macro", unit: "g", rdi: 170, upperLimit: null, sortOrder: 2 },
  { key: "carbs", name: "Carbohydrates", category: "macro", unit: "g", rdi: 290, upperLimit: null, sortOrder: 3 },
  { key: "fiber", name: "Fiber", category: "macro", unit: "g", rdi: 35, upperLimit: null, sortOrder: 4 },
  { key: "sugars", name: "Sugars", category: "macro", unit: "g", rdi: 0, upperLimit: 90, sortOrder: 5 },
  { key: "fat", name: "Total Fat", category: "macro", unit: "g", rdi: 80, upperLimit: null, sortOrder: 6 },

  // Fat Breakdown
  { key: "saturatedFat", name: "Saturated Fat", category: "fat", unit: "g", rdi: 0, upperLimit: 28, sortOrder: 10 },
  { key: "monounsaturatedFat", name: "Monounsaturated Fat", category: "fat", unit: "g", rdi: 35, upperLimit: null, sortOrder: 11 },
  { key: "polyunsaturatedFat", name: "Polyunsaturated Fat", category: "fat", unit: "g", rdi: 20, upperLimit: null, sortOrder: 12 },
  { key: "transFat", name: "Trans Fat", category: "fat", unit: "g", rdi: 0, upperLimit: 2, sortOrder: 13 },
  { key: "omega3", name: "Omega-3 (ALA+EPA+DHA)", category: "fat", unit: "g", rdi: 2.5, upperLimit: null, sortOrder: 14 },
  { key: "omega6", name: "Omega-6 (LA)", category: "fat", unit: "g", rdi: 10, upperLimit: null, sortOrder: 15 },
  { key: "cholesterol", name: "Cholesterol", category: "fat", unit: "mg", rdi: 0, upperLimit: null, sortOrder: 16 },

  // Vitamins (NNR 2023 / EFSA)
  { key: "vitaminA", name: "Vitamin A", category: "vitamin", unit: "µg", rdi: 800, upperLimit: 3000, sortOrder: 20 },
  { key: "vitaminC", name: "Vitamin C", category: "vitamin", unit: "mg", rdi: 110, upperLimit: 2000, sortOrder: 21 },
  { key: "vitaminD", name: "Vitamin D", category: "vitamin", unit: "µg", rdi: 10, upperLimit: 100, sortOrder: 22 },
  { key: "vitaminE", name: "Vitamin E", category: "vitamin", unit: "mg", rdi: 11, upperLimit: 300, sortOrder: 23 },
  { key: "vitaminK", name: "Vitamin K", category: "vitamin", unit: "µg", rdi: 75, upperLimit: null, sortOrder: 24 },
  { key: "vitaminB1", name: "Vitamin B1 (Thiamin)", category: "vitamin", unit: "mg", rdi: 1.2, upperLimit: null, sortOrder: 25 },
  { key: "vitaminB2", name: "Vitamin B2 (Riboflavin)", category: "vitamin", unit: "mg", rdi: 1.6, upperLimit: null, sortOrder: 26 },
  { key: "vitaminB3", name: "Vitamin B3 (Niacin)", category: "vitamin", unit: "mg", rdi: 16, upperLimit: 900, sortOrder: 27 },
  { key: "vitaminB5", name: "Vitamin B5 (Pantothenic)", category: "vitamin", unit: "mg", rdi: 5, upperLimit: null, sortOrder: 28 },
  { key: "vitaminB6", name: "Vitamin B6", category: "vitamin", unit: "mg", rdi: 1.6, upperLimit: 12, sortOrder: 29 },
  { key: "vitaminB7", name: "Vitamin B7 (Biotin)", category: "vitamin", unit: "µg", rdi: 40, upperLimit: null, sortOrder: 30 },
  { key: "vitaminB9", name: "Vitamin B9 (Folate)", category: "vitamin", unit: "µg", rdi: 330, upperLimit: 1000, sortOrder: 31 },
  { key: "vitaminB12", name: "Vitamin B12", category: "vitamin", unit: "µg", rdi: 4, upperLimit: null, sortOrder: 32 },
  { key: "choline", name: "Choline", category: "vitamin", unit: "mg", rdi: 400, upperLimit: 3500, sortOrder: 33 },

  // Minerals (NNR 2023 / EFSA)
  { key: "calcium", name: "Calcium", category: "mineral", unit: "mg", rdi: 950, upperLimit: 2500, sortOrder: 40 },
  { key: "iron", name: "Iron", category: "mineral", unit: "mg", rdi: 9, upperLimit: 45, sortOrder: 41 },
  { key: "magnesium", name: "Magnesium", category: "mineral", unit: "mg", rdi: 350, upperLimit: 700, sortOrder: 42 },
  { key: "phosphorus", name: "Phosphorus", category: "mineral", unit: "mg", rdi: 520, upperLimit: 3000, sortOrder: 43 },
  { key: "potassium", name: "Potassium", category: "mineral", unit: "mg", rdi: 3500, upperLimit: null, sortOrder: 44 },
  { key: "sodium", name: "Sodium", category: "mineral", unit: "mg", rdi: 1500, upperLimit: 2300, sortOrder: 45 },
  { key: "zinc", name: "Zinc", category: "mineral", unit: "mg", rdi: 11.7, upperLimit: 25, sortOrder: 46 },
  { key: "copper", name: "Copper", category: "mineral", unit: "mg", rdi: 0.9, upperLimit: 5, sortOrder: 47 },
  { key: "manganese", name: "Manganese", category: "mineral", unit: "mg", rdi: 3, upperLimit: 11, sortOrder: 48 },
  { key: "selenium", name: "Selenium", category: "mineral", unit: "µg", rdi: 90, upperLimit: 255, sortOrder: 49 },
  { key: "iodine", name: "Iodine", category: "mineral", unit: "µg", rdi: 150, upperLimit: 600, sortOrder: 50 },

  // Essential Amino Acids (for ~80kg adult, mg/day converted to g/day)
  { key: "histidine", name: "Histidine", category: "amino", unit: "g", rdi: 1.1, upperLimit: null, sortOrder: 60 },
  { key: "isoleucine", name: "Isoleucine", category: "amino", unit: "g", rdi: 1.6, upperLimit: null, sortOrder: 61 },
  { key: "leucine", name: "Leucine", category: "amino", unit: "g", rdi: 3.1, upperLimit: null, sortOrder: 62 },
  { key: "lysine", name: "Lysine", category: "amino", unit: "g", rdi: 2.4, upperLimit: null, sortOrder: 63 },
  { key: "methionine", name: "Methionine", category: "amino", unit: "g", rdi: 1.2, upperLimit: null, sortOrder: 64 },
  { key: "phenylalanine", name: "Phenylalanine", category: "amino", unit: "g", rdi: 2.0, upperLimit: null, sortOrder: 65 },
  { key: "threonine", name: "Threonine", category: "amino", unit: "g", rdi: 1.2, upperLimit: null, sortOrder: 66 },
  { key: "tryptophan", name: "Tryptophan", category: "amino", unit: "g", rdi: 0.35, upperLimit: null, sortOrder: 67 },
  { key: "valine", name: "Valine", category: "amino", unit: "g", rdi: 2.1, upperLimit: null, sortOrder: 68 },

  // Other & Starter Supplements
  { key: "water", name: "Water", category: "other", unit: "ml", rdi: 3000, upperLimit: null, sortOrder: 70 },
  { key: "caffeine", name: "Caffeine", category: "other", unit: "mg", rdi: 0, upperLimit: 400, sortOrder: 71 },
  { key: "creatine", name: "Creatine Monohydrate", category: "custom", unit: "g", rdi: 5, upperLimit: 20, sortOrder: 80 },
  { key: "electrolytes", name: "Electrolyte Mix", category: "custom", unit: "servings", rdi: 1, upperLimit: 4, sortOrder: 81 },
];

export const CATEGORY_LABELS: Record<NutrientCategory, string> = {
  macro: "Macros & Fiber",
  fat: "Fat Breakdown",
  vitamin: "Vitamins (NNR 2023)",
  mineral: "Minerals (NNR 2023)",
  amino: "Essential Amino Acids",
  other: "Hydration & Caffeine",
  custom: "Custom Supplements",
};

export function parseNutrientsJson(raw: string | null | undefined): NutrientMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const out: NutrientMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) {
        out[k] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function scaleNutrients(per100g: NutrientMap, grams: number): NutrientMap {
  const factor = Number.isFinite(grams) && grams > 0 ? grams / 100 : 0;
  const scaled: NutrientMap = {};
  for (const [k, v] of Object.entries(per100g)) {
    const val = v * factor;
    if (Number.isFinite(val)) {
      scaled[k] = roundNutrient(val);
    }
  }
  return scaled;
}

export function sumNutrients(maps: NutrientMap[]): NutrientMap {
  const total: NutrientMap = {};
  for (const map of maps) {
    for (const [k, v] of Object.entries(map)) {
      if (Number.isFinite(v)) {
        total[k] = (total[k] ?? 0) + v;
      }
    }
  }
  for (const k of Object.keys(total)) {
    total[k] = roundNutrient(total[k]);
  }
  return total;
}

export function roundNutrient(value: number): number {
  if (Math.abs(value) >= 100) return Math.round(value * 10) / 10;
  return Math.round(value * 100) / 100;
}

/**
 * Distinct semantic status:
 * - "ul_exceeded" takes priority over everything (crimson highlight + show UL value)
 * - Ceiling nutrients (rdi <= 0 or in CEILING_NUTRIENT_KEYS) never show "low" amber:
 *   they return "approaching" at >= 80% of UL, else "met".
 * - Standard nutrients: "met" (>= 100% RDI), "approaching" (75–99%), "low" (< 75%).
 */
export function getNutrientStatus(
  amount: number,
  rdi: number,
  upperLimit: number | null | undefined,
  key?: string
): NutrientStatus {
  if (upperLimit !== null && upperLimit !== undefined && upperLimit > 0 && amount > upperLimit) {
    return "ul_exceeded";
  }
  const isCeiling = rdi <= 0 || (key !== undefined && CEILING_NUTRIENT_KEYS.has(key));
  if (isCeiling) {
    if (upperLimit !== null && upperLimit !== undefined && upperLimit > 0 && amount >= upperLimit * 0.8) {
      return "approaching";
    }
    return "met";
  }
  const pct = (amount / rdi) * 100;
  if (pct >= 100) return "met";
  if (pct >= 75) return "approaching";
  return "low";
}

export function computeNutrientRatios(totals: NutrientMap): NutrientRatioResult[] {
  const o6 = totals.omega6 ?? 0;
  const o3 = totals.omega3 ?? 0;
  const na = totals.sodium ?? 0;
  const k = totals.potassium ?? 0;
  const ca = totals.calcium ?? 0;
  const mg = totals.magnesium ?? 0;

  const omegaRatio = o3 > 0 ? o6 / o3 : null;
  const naKRatio = k > 0 ? na / k : null;
  const caMgRatio = mg > 0 ? ca / mg : null;

  return [
    {
      key: "omega6_omega3",
      label: "Omega-6 : Omega-3",
      value: omegaRatio !== null ? Math.round(omegaRatio * 10) / 10 : null,
      formatted: omegaRatio !== null ? `${(Math.round(omegaRatio * 10) / 10).toFixed(1)} : 1` : "—",
      optimalLabel: "Target ≤ 4.0 : 1",
      status: omegaRatio === null ? "no_data" : omegaRatio <= 4.0 ? "optimal" : "warn",
      description: "Lower ratios support balanced inflammation signaling.",
    },
    {
      key: "sodium_potassium",
      label: "Sodium : Potassium",
      value: naKRatio !== null ? Math.round(naKRatio * 100) / 100 : null,
      formatted: naKRatio !== null ? `${(Math.round(naKRatio * 100) / 100).toFixed(2)} : 1` : "—",
      optimalLabel: "Target ≤ 0.60 : 1",
      status: naKRatio === null ? "no_data" : naKRatio <= 0.6 ? "optimal" : "warn",
      description: "Balances electrolyte pressure & cardiovascular health.",
    },
    {
      key: "calcium_magnesium",
      label: "Calcium : Magnesium",
      value: caMgRatio !== null ? Math.round(caMgRatio * 100) / 100 : null,
      formatted: caMgRatio !== null ? `${(Math.round(caMgRatio * 100) / 100).toFixed(2)} : 1` : "—",
      optimalLabel: "Target 1.5 – 2.5 : 1",
      status:
        caMgRatio === null
          ? "no_data"
          : caMgRatio >= 1.5 && caMgRatio <= 2.5
          ? "optimal"
          : "warn",
      description: "Supports bone mineralization and neuromuscular recovery.",
    },
  ];
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Formats an ISO date ("YYYY-MM-DD" or ISO timestamp) as "DD MM YYYY".
 */
export function formatDisplayDate(input: string | null | undefined): string {
  if (!input) return "";
  const m = String(input).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(input);
  return `${m[3]} ${m[2]} ${m[1]}`;
}

/**
 * Formats an ISO date ("YYYY-MM-DD" or ISO timestamp) as "DD MM" for compact chart labels.
 */
export function formatShortDate(input: string | null | undefined): string {
  if (!input) return "";
  const m = String(input).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(input);
  return `${m[3]} ${m[2]}`;
}

/**
 * Lowercases and strips diacritics (e.g., ä -> a, ö -> o, å -> a) so Finnish
 * and English food searches work with or without umlauts.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export type MacroGoalField = "calories" | "protein" | "carbs" | "fat";

export interface MacroGoalsState {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export type MacroLocks = Record<MacroGoalField, boolean>;

export interface MacroBalanceResult {
  goals: MacroGoalsState;
  autoField: MacroGoalField | null;
  macroKcal: number;
  overflowKcal: number;
}

const MACRO_KCAL_PER_G: Record<Exclude<MacroGoalField, "calories">, number> = {
  protein: 4,
  carbs: 4,
  fat: 9,
};

const ALL_MACRO_FIELDS: MacroGoalField[] = ["calories", "protein", "carbs", "fat"];
const MACRO_ONLY_FIELDS: Array<Exclude<MacroGoalField, "calories">> = ["protein", "carbs", "fat"];

function solveSingleField(
  goals: MacroGoalsState,
  target: MacroGoalField
): { goals: MacroGoalsState; overflowKcal: number } {
  const next = { ...goals };
  let overflowKcal = 0;

  if (target === "calories") {
    next.calories = Math.round(next.protein * 4 + next.carbs * 4 + next.fat * 9);
  } else if (target === "carbs") {
    const rem = next.calories - next.protein * 4 - next.fat * 9;
    next.carbs = Math.max(0, Math.round(rem / 4));
    overflowKcal = rem < 0 ? Math.round(-rem) : 0;
  } else if (target === "protein") {
    const rem = next.calories - next.carbs * 4 - next.fat * 9;
    next.protein = Math.max(0, Math.round(rem / 4));
    overflowKcal = rem < 0 ? Math.round(-rem) : 0;
  } else {
    const rem = next.calories - next.protein * 4 - next.carbs * 4;
    next.fat = Math.max(0, Math.round(rem / 9));
    overflowKcal = rem < 0 ? Math.round(-rem) : 0;
  }

  return { goals: next, overflowKcal };
}

/**
 * Recomputes the single remaining unlocked field (if 3 of 4 are locked).
 */
export function recomputeForLocks(
  current: MacroGoalsState,
  locks: MacroLocks
): MacroBalanceResult {
  const unlocked = ALL_MACRO_FIELDS.filter((f) => !locks[f]);
  if (unlocked.length === 1) {
    const autoField = unlocked[0];
    const solved = solveSingleField(current, autoField);
    return {
      goals: solved.goals,
      autoField,
      macroKcal: Math.round(
        solved.goals.protein * 4 + solved.goals.carbs * 4 + solved.goals.fat * 9
      ),
      overflowKcal: solved.overflowKcal,
    };
  }
  return {
    goals: { ...current },
    autoField: null,
    macroKcal: Math.round(current.protein * 4 + current.carbs * 4 + current.fat * 9),
    overflowKcal: 0,
  };
}

/**
 * Balances daily calorie & macro goals using Atwater factors (4/4/9 kcal/g)
 * while respecting locked fields.
 */
export function rebalanceMacroGoals(
  current: MacroGoalsState,
  changedField: MacroGoalField,
  newValue: number,
  locks: MacroLocks
): MacroBalanceResult {
  const cleanVal = Number.isFinite(newValue) && newValue >= 0 ? newValue : 0;
  let next: MacroGoalsState = { ...current, [changedField]: cleanVal };
  const unlocked = ALL_MACRO_FIELDS.filter((f) => !locks[f]);
  let autoField: MacroGoalField | null = null;
  let overflowKcal = 0;

  if (unlocked.length === 1) {
    autoField = unlocked[0];
    const solved = solveSingleField(next, autoField);
    next = solved.goals;
    overflowKcal = solved.overflowKcal;
  } else if (changedField !== "calories" && !locks.calories) {
    autoField = "calories";
    const solved = solveSingleField(next, "calories");
    next = solved.goals;
    overflowKcal = solved.overflowKcal;
  } else if (changedField !== "calories" && locks.calories) {
    const priority: Array<Exclude<MacroGoalField, "calories">> = ["carbs", "fat", "protein"];
    const absorb = priority.find((f) => f !== changedField && !locks[f]);
    if (absorb) {
      autoField = absorb;
      const solved = solveSingleField(next, absorb);
      next = solved.goals;
      overflowKcal = solved.overflowKcal;
    }
  } else if (changedField === "calories") {
    const unlockedMacros = MACRO_ONLY_FIELDS.filter((m) => !locks[m]);
    const lockedMacroKcal = MACRO_ONLY_FIELDS.filter((m) => locks[m]).reduce(
      (sum, m) => sum + next[m] * MACRO_KCAL_PER_G[m],
      0
    );
    const rem = next.calories - lockedMacroKcal;

    if (rem <= 0) {
      for (const m of unlockedMacros) next[m] = 0;
      overflowKcal = Math.round(-rem);
    } else if (unlockedMacros.length === 1) {
      autoField = unlockedMacros[0];
      const solved = solveSingleField(next, autoField);
      next = solved.goals;
      overflowKcal = solved.overflowKcal;
    } else if (unlockedMacros.length > 1) {
      const currentUnlockedKcal = unlockedMacros.reduce(
        (sum, m) => sum + next[m] * MACRO_KCAL_PER_G[m],
        0
      );
      if (currentUnlockedKcal <= 0) {
        if (unlockedMacros.includes("carbs")) {
          next.carbs = Math.round(rem / 4);
          autoField = "carbs";
        } else {
          const first = unlockedMacros[0];
          next[first] = Math.round(rem / MACRO_KCAL_PER_G[first]);
          autoField = first;
        }
      } else {
        for (const m of unlockedMacros) {
          const share = (next[m] * MACRO_KCAL_PER_G[m]) / currentUnlockedKcal;
          next[m] = Math.max(0, Math.round((rem * share) / MACRO_KCAL_PER_G[m]));
        }
      }
    }
  }

  return {
    goals: next,
    autoField,
    macroKcal: Math.round(next.protein * 4 + next.carbs * 4 + next.fat * 9),
    overflowKcal,
  };
}

/**
 * Folds QuickLogEntry rows (water, creatine, caffeine, custom supplements) into
 * daily nutrient totals, expanding each logged supplement's configured
 * `nutrientsJson` contribution map (per 1 logged unit).
 */
export function applyQuickLogTotals(
  baseTotals: NutrientMap,
  quickLogs: Array<{ nutrientKey: string; amount: number }>,
  targetNutrientsByKey: Record<string, NutrientMap>
): { totals: NutrientMap; loggedWaterMl: number } {
  const totals: NutrientMap = { ...baseTotals };
  let loggedWaterMl = 0;

  for (const q of quickLogs) {
    if (!Number.isFinite(q.amount) || q.amount <= 0) continue;
    totals[q.nutrientKey] = roundNutrient((totals[q.nutrientKey] ?? 0) + q.amount);
    if (q.nutrientKey === "water") {
      loggedWaterMl += q.amount;
    }

    const contrib = targetNutrientsByKey[q.nutrientKey];
    if (!contrib) continue;

    for (const [k, perUnit] of Object.entries(contrib)) {
      if (k === q.nutrientKey) continue; // avoid double-counting self
      if (!Number.isFinite(perUnit) || perUnit <= 0) continue;
      const added = perUnit * q.amount;
      totals[k] = roundNutrient((totals[k] ?? 0) + added);
      if (k === "water") {
        loggedWaterMl += added;
      }
    }
  }

  return { totals, loggedWaterMl: Math.round(loggedWaterMl) };
}

const SINGLE_UNIT_WORDS = new Set([
  "capsule",
  "capsules",
  "tablet",
  "tablets",
  "pill",
  "pills",
  "serving",
  "servings",
  "drop",
  "drops",
  "scoop",
  "scoops",
  "softgel",
  "softgels",
  "gummy",
  "gummies",
  "pack",
  "packs",
  "pouch",
  "pouches",
]);

export function defaultSupplementLogStep(unit: string, rdi: number): number {
  const u = unit.trim().toLowerCase();
  if (SINGLE_UNIT_WORDS.has(u)) return 1;
  if (Number.isFinite(rdi) && rdi > 0 && rdi <= 2) return rdi > 1 ? 1 : rdi;
  if (Number.isFinite(rdi) && rdi > 0) return rdi;
  return 1;
}
