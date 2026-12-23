import { type NutrientMap, roundNutrient } from "./nutrients";

export interface ExternalFoodResult {
  externalId: string;
  name: string;
  brand?: string;
  barcode?: string;
  source: "off" | "usda";
  servingSizeG: number;
  servingLabel: string;
  nutrientsPer100g: NutrientMap;
}

function num(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? roundNutrient(n) : undefined;
}

function mapOffNutriments(n: Record<string, unknown>): NutrientMap {
  const out: NutrientMap = {};
  const set = (key: string, val: number | undefined) => {
    if (val !== undefined) out[key] = val;
  };

  // Energy
  const kcal = num(n["energy-kcal_100g"]) ?? num(n["energy-kcal"]);
  if (kcal !== undefined) {
    out.calories = kcal;
  } else {
    const kj = num(n["energy-kj_100g"]) ?? num(n["energy_100g"]);
    if (kj !== undefined) out.calories = roundNutrient(kj / 4.184);
  }

  set("protein", num(n["proteins_100g"]));
  set("carbs", num(n["carbohydrates_100g"]));
  set("fiber", num(n["fiber_100g"]));
  set("sugars", num(n["sugars_100g"]));
  set("fat", num(n["fat_100g"]));
  set("saturatedFat", num(n["saturated-fat_100g"]));
  set("monounsaturatedFat", num(n["monounsaturated-fat_100g"]));
  set("polyunsaturatedFat", num(n["polyunsaturated-fat_100g"]));
  set("transFat", num(n["trans-fat_100g"]));

  const omega3 = num(n["omega-3-fat_100g"]);
  if (omega3 !== undefined) set("omega3", omega3);
  const omega6 = num(n["omega-6-fat_100g"]);
  if (omega6 !== undefined) set("omega6", omega6);

  const chol = num(n["cholesterol_100g"]);
  if (chol !== undefined) set("cholesterol", roundNutrient(chol * 1000)); // g -> mg

  // Sodium (OFF reports in g)
  const sodiumG = num(n["sodium_100g"]);
  const saltG = num(n["salt_100g"]);
  if (sodiumG !== undefined) {
    set("sodium", roundNutrient(sodiumG * 1000));
  } else if (saltG !== undefined) {
    set("sodium", roundNutrient(saltG * 393.4));
  }

  // Common OFF vitamins & minerals (g -> mg or µg)
  const toMg = (k: string) => {
    const v = num(n[k]);
    return v !== undefined ? roundNutrient(v * 1000) : undefined;
  };
  const toUg = (k: string) => {
    const v = num(n[k]);
    return v !== undefined ? roundNutrient(v * 1_000_000) : undefined;
  };

  set("vitaminA", toUg("vitamin-a_100g"));
  set("vitaminC", toMg("vitamin-c_100g"));
  set("vitaminD", toUg("vitamin-d_100g"));
  set("vitaminE", toMg("vitamin-e_100g"));
  set("vitaminK", toUg("vitamin-k_100g"));
  set("vitaminB1", toMg("vitamin-b1_100g"));
  set("vitaminB2", toMg("vitamin-b2_100g"));
  set("vitaminB3", toMg("vitamin-pp_100g"));
  set("vitaminB5", toMg("pantothenic-acid_100g"));
  set("vitaminB6", toMg("vitamin-b6_100g"));
  set("vitaminB7", toUg("biotin_100g"));
  set("vitaminB9", toUg("vitamin-b9_100g"));
  set("vitaminB12", toUg("vitamin-b12_100g"));

  set("calcium", toMg("calcium_100g"));
  set("iron", toMg("iron_100g"));
  set("magnesium", toMg("magnesium_100g"));
  set("phosphorus", toMg("phosphorus_100g"));
  set("potassium", toMg("potassium_100g"));
  set("zinc", toMg("zinc_100g"));
  set("copper", toMg("copper_100g"));
  set("manganese", toMg("manganese_100g"));
  set("selenium", toUg("selenium_100g"));
  set("iodine", toUg("iodine_100g"));

  return out;
}

function formatOffName(p: Record<string, unknown>): string {
  const en = String(p.product_name_en || "").trim();
  const fi = String(p.product_name_fi || "").trim();
  const fallback = String(p.product_name || "").trim();
  if (en && fi && en.toLowerCase() !== fi.toLowerCase()) {
    return `${en} / ${fi}`;
  }
  if (fallback && fi && fallback.toLowerCase() !== fi.toLowerCase()) {
    return `${fallback} / ${fi}`;
  }
  return en || fi || fallback;
}

export async function lookupOpenFoodFactsBarcode(
  barcode: string
): Promise<ExternalFoodResult | null> {
  const clean = barcode.replace(/[^0-9A-Za-z]/g, "");
  if (!clean) return null;

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json`,
      {
        headers: { "User-Agent": "LIFTER/1.0 (personal nutrition tracker)" },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.status !== 1 || !data?.product) return null;
    const p = data.product as Record<string, unknown>;
    const name = formatOffName(p);
    if (!name) return null;

    return {
      externalId: `off:${clean}`,
      name,
      brand: p.brands ? String(p.brands).split(",")[0].trim() : undefined,
      barcode: clean,
      source: "off",
      servingSizeG: num(p.serving_quantity) ?? 100,
      servingLabel: p.serving_size ? String(p.serving_size) : "100g",
      nutrientsPer100g: mapOffNutriments((p.nutriments || {}) as Record<string, unknown>),
    };
  } catch {
    return null;
  }
}

export async function searchOpenFoodFacts(
  query: string,
  limit = 8
): Promise<ExternalFoodResult[]> {
  try {
    const url = new URL("https://world.openfoodfacts.org/cgi/search.pl");
    url.searchParams.set("search_terms", query);
    url.searchParams.set("search_simple", "1");
    url.searchParams.set("action", "process");
    url.searchParams.set("json", "1");
    url.searchParams.set("page_size", String(limit));
    url.searchParams.set(
      "fields",
      "code,product_name,product_name_en,product_name_fi,brands,serving_quantity,serving_size,nutriments"
    );

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "LIFTER/1.0 (personal nutrition tracker)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const products = Array.isArray(data?.products) ? data.products : [];
    const results: ExternalFoodResult[] = [];
    for (const p of products) {
      const name = formatOffName(p as Record<string, unknown>);
      if (!name || !p.nutriments) continue;
      results.push({
        externalId: `off:${p.code || name}`,
        name,
        brand: p.brands ? String(p.brands).split(",")[0].trim() : undefined,
        barcode: p.code ? String(p.code) : undefined,
        source: "off",
        servingSizeG: num(p.serving_quantity) ?? 100,
        servingLabel: p.serving_size ? String(p.serving_size) : "100g",
        nutrientsPer100g: mapOffNutriments(p.nutriments as Record<string, unknown>),
      });
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * USDA FoodData Central nutrient ID -> LIFTER nutrient key mapping.
 * Values in USDA search API are already per 100g (unit conversion applied only where noted).
 */
const USDA_NUTRIENT_MAP: Record<number, { key: string; scale?: number }> = {
  1008: { key: "calories" },
  1003: { key: "protein" },
  1005: { key: "carbs" },
  1079: { key: "fiber" },
  2000: { key: "sugars" },
  1004: { key: "fat" },
  1258: { key: "saturatedFat" },
  1292: { key: "monounsaturatedFat" },
  1293: { key: "polyunsaturatedFat" },
  1257: { key: "transFat" },
  1253: { key: "cholesterol" },
  // Omega-3 & Omega-6 fatty acids (grams per 100g)
  1404: { key: "omega3" }, // 18:3 n-3 ALA
  1278: { key: "omega3" }, // EPA
  1272: { key: "omega3" }, // DHA
  1316: { key: "omega6" }, // 18:2 n-6 LA
  // Vitamins
  1106: { key: "vitaminA" }, // RAE µg
  1162: { key: "vitaminC" }, // mg
  1114: { key: "vitaminD" }, // µg
  1109: { key: "vitaminE" }, // mg
  1185: { key: "vitaminK" }, // µg
  1165: { key: "vitaminB1" }, // mg
  1166: { key: "vitaminB2" }, // mg
  1167: { key: "vitaminB3" }, // mg
  1170: { key: "vitaminB5" }, // mg
  1175: { key: "vitaminB6" }, // mg
  1176: { key: "vitaminB7" }, // µg
  1177: { key: "vitaminB9" }, // µg
  1178: { key: "vitaminB12" }, // µg
  1180: { key: "choline" }, // mg
  // Minerals
  1087: { key: "calcium" }, // mg
  1089: { key: "iron" }, // mg
  1090: { key: "magnesium" }, // mg
  1091: { key: "phosphorus" }, // mg
  1092: { key: "potassium" }, // mg
  1093: { key: "sodium" }, // mg
  1095: { key: "zinc" }, // mg
  1098: { key: "copper" }, // mg
  1101: { key: "manganese" }, // mg
  1103: { key: "selenium" }, // µg
  1100: { key: "iodine" }, // µg
  // Essential Amino Acids (g per 100g)
  1221: { key: "histidine" },
  1212: { key: "isoleucine" },
  1213: { key: "leucine" },
  1214: { key: "lysine" },
  1215: { key: "methionine" },
  1217: { key: "phenylalanine" },
  1211: { key: "threonine" },
  1210: { key: "tryptophan" },
  1219: { key: "valine" },
  // Other
  1057: { key: "caffeine" }, // mg
};

export async function searchUSDA(
  query: string,
  limit = 8
): Promise<ExternalFoodResult[]> {
  const apiKey = process.env.USDA_API_KEY || "DEMO_KEY";
  try {
    const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("query", query);
    url.searchParams.set("pageSize", String(limit));
    url.searchParams.set("dataType", "Foundation,SR Legacy,Branded");

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const foods = Array.isArray(data?.foods) ? data.foods : [];
    const results: ExternalFoodResult[] = [];

    for (const f of foods) {
      const nutrients: NutrientMap = {};
      const list = Array.isArray(f.foodNutrients) ? f.foodNutrients : [];
      for (const fn of list) {
        const mapping = USDA_NUTRIENT_MAP[Number(fn.nutrientId)];
        if (!mapping) continue;
        const val = num(fn.value);
        if (val === undefined) continue;
        const scaled = mapping.scale ? val * mapping.scale : val;
        // Sum omega-3 sub-fractions (ALA + EPA + DHA)
        if (mapping.key === "omega3") {
          nutrients.omega3 = roundNutrient((nutrients.omega3 ?? 0) + scaled);
        } else {
          nutrients[mapping.key] = roundNutrient(scaled);
        }
      }

      results.push({
        externalId: `usda:${f.fdcId}`,
        name: String(f.description || "").trim(),
        brand: f.brandOwner ? String(f.brandOwner) : undefined,
        barcode: f.gtinUpc ? String(f.gtinUpc) : undefined,
        source: "usda",
        servingSizeG: num(f.servingSize) ?? 100,
        servingLabel: f.householdServingFullText
          ? String(f.householdServingFullText)
          : "100g",
        nutrientsPer100g: nutrients,
      });
    }
    return results;
  } catch {
    return [];
  }
}
