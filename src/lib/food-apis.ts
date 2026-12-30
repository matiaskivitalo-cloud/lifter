import { type NutrientMap, normalizeSearchText, roundNutrient } from "./nutrients";

export interface ExternalFoodResult {
  externalId: string;
  name: string;
  brand?: string;
  barcode?: string;
  source: "off" | "nordic" | "skaupat" | "usda";
  servingSizeG: number;
  servingLabel: string;
  nutrientsPer100g: NutrientMap;
  hasEmptyNutriments?: boolean;
}

export type OffBarcodeLookupResult =
  | { status: "found"; food: ExternalFoodResult }
  | { status: "not_found" }
  | { status: "rate_limited"; retryAfterSec?: number }
  | { status: "upstream_error"; message: string };

/** Parses a finite non-negative number WITHOUT rounding (used before unit scaling). */
function rawNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function num(v: unknown): number | undefined {
  const n = rawNum(v);
  return n !== undefined ? roundNutrient(n) : undefined;
}

export function mapOffNutriments(n: Record<string, unknown>): NutrientMap {
  const out: NutrientMap = {};
  const set = (key: string, val: number | undefined) => {
    if (val !== undefined) out[key] = val;
  };
  const setPositive = (key: string, val: number | undefined) => {
    if (val !== undefined && val > 0) out[key] = val;
  };

  // Core macros
  const protein = num(n["proteins_100g"]);
  const carbs = num(n["carbohydrates_100g"]);
  const fiber = num(n["fiber_100g"]);
  const sugars = num(n["sugars_100g"]);
  const fat = num(n["fat_100g"]);
  const saturatedFat = num(n["saturated-fat_100g"]);

  // Energy (sanity-check kcal against kJ/4.184 and Atwater when both are present)
  const kcalRaw = rawNum(n["energy-kcal_100g"]) ?? rawNum(n["energy-kcal"]);
  const kjRaw = rawNum(n["energy-kj_100g"]) ?? rawNum(n["energy_100g"]);
  const kjAsKcal = kjRaw !== undefined ? kjRaw / 4.184 : undefined;
  const atwaterKcal =
    (protein ?? 0) * 4 +
    (carbs ?? 0) * 4 +
    (fat ?? 0) * 9 +
    (fiber ?? 0) * 2;

  if (kcalRaw !== undefined && kjAsKcal !== undefined && atwaterKcal > 20) {
    const kcalErr = Math.abs(kcalRaw - atwaterKcal) / atwaterKcal;
    const kjErr = Math.abs(kjAsKcal - atwaterKcal) / atwaterKcal;
    out.calories = kcalErr > 0.25 && kjErr < kcalErr
      ? roundNutrient(kjAsKcal)
      : roundNutrient(kcalRaw);
  } else if (kcalRaw !== undefined) {
    out.calories = roundNutrient(kcalRaw);
  } else if (kjAsKcal !== undefined) {
    out.calories = roundNutrient(kjAsKcal);
  }

  set("protein", protein);
  set("carbs", carbs);
  set("fiber", fiber);
  set("sugars", sugars);
  set("fat", fat);
  set("saturatedFat", saturatedFat);
  setPositive("monounsaturatedFat", num(n["monounsaturated-fat_100g"]));
  setPositive("polyunsaturatedFat", num(n["polyunsaturated-fat_100g"]));
  setPositive("transFat", num(n["trans-fat_100g"]));

  setPositive("omega3", num(n["omega-3-fat_100g"]));
  setPositive("omega6", num(n["omega-6-fat_100g"]));

  const cholRaw = rawNum(n["cholesterol_100g"]);
  if (cholRaw !== undefined && cholRaw > 0) {
    set("cholesterol", roundNutrient(cholRaw * 1000)); // g -> mg
  }

  // Sodium (OFF reports in g; scale BEFORE rounding)
  const sodiumG = rawNum(n["sodium_100g"]);
  const saltG = rawNum(n["salt_100g"]);
  if (sodiumG !== undefined) {
    setPositive("sodium", roundNutrient(sodiumG * 1000));
  } else if (saltG !== undefined) {
    setPositive("sodium", roundNutrient(saltG * 393.4));
  }

  // Common OFF vitamins & minerals (g -> mg or µg; scale BEFORE rounding!)
  const toMg = (k: string) => {
    const v = rawNum(n[k]);
    return v !== undefined && v > 0 ? roundNutrient(v * 1000) : undefined;
  };
  const toUg = (k: string) => {
    const v = rawNum(n[k]);
    return v !== undefined && v > 0 ? roundNutrient(v * 1_000_000) : undefined;
  };

  setPositive("vitaminA", toUg("vitamin-a_100g"));
  setPositive("vitaminC", toMg("vitamin-c_100g"));
  setPositive("vitaminD", toUg("vitamin-d_100g"));
  setPositive("vitaminE", toMg("vitamin-e_100g"));
  setPositive("vitaminK", toUg("vitamin-k_100g"));
  setPositive("vitaminB1", toMg("vitamin-b1_100g"));
  setPositive("vitaminB2", toMg("vitamin-b2_100g"));
  setPositive("vitaminB3", toMg("vitamin-pp_100g") ?? toMg("vitamin-b3_100g"));
  setPositive("vitaminB5", toMg("pantothenic-acid_100g"));
  setPositive("vitaminB6", toMg("vitamin-b6_100g"));
  setPositive("vitaminB7", toUg("biotin_100g"));
  setPositive("vitaminB9", toUg("vitamin-b9_100g") ?? toUg("folates_100g"));
  setPositive("vitaminB12", toUg("vitamin-b12_100g"));
  setPositive("choline", toMg("choline_100g"));

  setPositive("calcium", toMg("calcium_100g"));
  setPositive("iron", toMg("iron_100g"));
  setPositive("magnesium", toMg("magnesium_100g"));
  setPositive("phosphorus", toMg("phosphorus_100g"));
  setPositive("potassium", toMg("potassium_100g"));
  setPositive("zinc", toMg("zinc_100g"));
  setPositive("copper", toMg("copper_100g"));
  setPositive("manganese", toMg("manganese_100g"));
  setPositive("selenium", toUg("selenium_100g"));
  setPositive("iodine", toUg("iodine_100g"));
  setPositive("caffeine", toMg("caffeine_100g"));

  return out;
}

function formatOffName(p: Record<string, unknown>, barcode?: string): string {
  const en = String(p.product_name_en || "").trim();
  const fi = String(p.product_name_fi || "").trim();
  const fallback = String(p.product_name || "").trim();
  if (en && fi && en.toLowerCase() !== fi.toLowerCase()) {
    return `${en} / ${fi}`;
  }
  if (fallback && fi && fallback.toLowerCase() !== fi.toLowerCase()) {
    return `${fallback} / ${fi}`;
  }
  const primary = en || fi || fallback;
  if (primary) return primary;

  const genericFi = String(p.generic_name_fi || "").trim();
  const genericEn = String(p.generic_name_en || "").trim();
  const generic = String(p.generic_name || "").trim();
  const brand = p.brands ? String(p.brands).split(",")[0].trim() : "";
  if (genericFi && brand) return `${brand} ${genericFi}`;
  if (genericFi) return genericFi;
  if (genericEn && brand) return `${brand} ${genericEn}`;
  if (genericEn) return genericEn;
  if (generic) return generic;
  if (brand) return barcode ? `${brand} (${barcode})` : brand;
  return "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function lookupOpenFoodFactsBarcodeDetailed(
  barcode: string
): Promise<OffBarcodeLookupResult> {
  const clean = barcode.replace(/[^0-9A-Za-z]/g, "");
  if (!clean) return { status: "not_found" };

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "LIFTER/1.0 (personal nutrition tracker)" },
        signal: AbortSignal.timeout(8000),
      });

      if (res.status === 429 || res.status === 503) {
        const retryHeader = Number(res.headers.get("retry-after"));
        const waitMs =
          Number.isFinite(retryHeader) && retryHeader > 0
            ? Math.min(2500, retryHeader * 1000)
            : 1500;
        if (attempt === 0) {
          await sleep(waitMs);
          continue;
        }
        if (res.status === 429) {
          return {
            status: "rate_limited",
            retryAfterSec:
              Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : undefined,
          };
        }
        return {
          status: "upstream_error",
          message: "Open Food Facts is temporarily unavailable.",
        };
      }

      if (res.status === 404) {
        return { status: "not_found" };
      }

      if (!res.ok) {
        return {
          status: "upstream_error",
          message: `Open Food Facts returned HTTP ${res.status}.`,
        };
      }

      const data = await res.json();
      if (data?.status !== 1 || !data?.product) {
        return { status: "not_found" };
      }
      const p = data.product as Record<string, unknown>;
      const name = formatOffName(p, clean) || `Product ${clean}`;
      const nutrientsPer100g = mapOffNutriments(
        (p.nutriments || {}) as Record<string, unknown>
      );

      return {
        status: "found",
        food: {
          externalId: `off:${clean}`,
          name,
          brand: p.brands ? String(p.brands).split(",")[0].trim() : undefined,
          barcode: clean,
          source: "off",
          servingSizeG: num(p.serving_quantity) ?? 100,
          servingLabel: p.serving_size ? String(p.serving_size) : "100g",
          nutrientsPer100g,
          hasEmptyNutriments: Object.keys(nutrientsPer100g).length === 0,
        },
      };
    } catch {
      if (attempt === 0) {
        await sleep(800);
        continue;
      }
      return {
        status: "upstream_error",
        message: "Could not reach Open Food Facts.",
      };
    }
  }

  return { status: "upstream_error", message: "Could not reach Open Food Facts." };
}

function escapeLuceneQuery(input: string): string {
  return input.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, " ").replace(/\s+/g, " ").trim();
}

function parseOffSearchHits(hits: unknown[]): ExternalFoodResult[] {
  const results: ExternalFoodResult[] = [];
  for (const raw of hits) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const name = formatOffName(p);
    if (!name || !p.nutriments || typeof p.nutriments !== "object") continue;
    const nutrientsPer100g = mapOffNutriments(p.nutriments as Record<string, unknown>);
    if (Object.keys(nutrientsPer100g).length === 0) continue;

    const code = p.code ? String(p.code) : undefined;
    const brands = Array.isArray(p.brands)
      ? String(p.brands[0] || "").trim()
      : p.brands
      ? String(p.brands).split(",")[0].trim()
      : undefined;

    results.push({
      externalId: `off:${code || name}`,
      name,
      brand: brands || undefined,
      barcode: code,
      source: "off",
      servingSizeG: num(p.serving_quantity) ?? 100,
      servingLabel: p.serving_size ? String(p.serving_size) : "100g",
      nutrientsPer100g,
    });
  }
  return results;
}

async function queryOffSearchEndpoint(q: string, pageSize: number): Promise<ExternalFoodResult[]> {
  try {
    const url = new URL("https://search.openfoodfacts.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("page_size", String(pageSize));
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
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    return parseOffSearchHits(hits);
  } catch {
    return [];
  }
}

/**
 * Finland-first Open Food Facts search via Search-a-licious API.
 * Prioritizes products tagged `en:finland`, then falls back to global matches.
 */
export async function searchOpenFoodFacts(
  query: string,
  limit = 6
): Promise<ExternalFoodResult[]> {
  const safe = escapeLuceneQuery(query);
  if (!safe) return [];

  const fiHits = await queryOffSearchEndpoint(
    `(${safe}) AND countries:"en:finland"`,
    limit * 2
  );
  const seen = new Set<string>();
  const combined: ExternalFoodResult[] = [];

  for (const item of fiHits) {
    const key = item.barcode || item.externalId;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(item);
    if (combined.length >= limit) return combined;
  }

  const globalHits = await queryOffSearchEndpoint(safe, limit * 2);
  for (const item of globalHits) {
    const key = item.barcode || item.externalId;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(item);
    if (combined.length >= limit) break;
  }

  return combined;
}

/* -------------------------------------------------------------------------- */
/*  Nordic Food Composition Database (Matvaretabellen, Norway — NNR aligned)  */
/* -------------------------------------------------------------------------- */

const MATVARETABELLEN_URL = "https://www.matvaretabellen.no/api/en/foods.json";
const NORDIC_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CachedNordicItem {
  result: ExternalFoodResult;
  nameNorm: string;
  haystack: string;
}

let nordicCache: { items: CachedNordicItem[]; fetchedAt: number } | null = null;
let nordicInFlight: Promise<CachedNordicItem[]> | null = null;

const CORE_MACRO_KEYS = new Set([
  "protein",
  "carbs",
  "fiber",
  "sugars",
  "fat",
  "saturatedFat",
]);

const MATVARETABELLEN_CONSTITUENT_MAP: Record<string, string> = {
  Protein: "protein",
  Karbo: "carbs",
  Fiber: "fiber",
  Sukker: "sugars",
  Fett: "fat",
  Mettet: "saturatedFat",
  Enumet: "monounsaturatedFat",
  Flerum: "polyunsaturatedFat",
  Trans: "transFat",
  "Omega-3": "omega3",
  "Omega-6": "omega6",
  Kolest: "cholesterol",
  Vann: "water",
  "Vit C": "vitaminC",
  "Vit D": "vitaminD",
  "Vit E": "vitaminE",
  "Vit B1": "vitaminB1",
  "Vit B2": "vitaminB2",
  Niacin: "vitaminB3",
  "Vit B6": "vitaminB6",
  BIOT: "vitaminB7",
  Folat: "vitaminB9",
  "Vit B12": "vitaminB12",
  CHOLN: "choline",
  Ca: "calcium",
  Fe: "iron",
  Mg: "magnesium",
  P: "phosphorus",
  K: "potassium",
  Na: "sodium",
  Zn: "zinc",
  Cu: "copper",
  Se: "selenium",
  I: "iodine",
};

export function mapMatvaretabellenFood(
  raw: Record<string, unknown>
): ExternalFoodResult | null {
  const foodId = String(raw.foodId || "").trim();
  const name = String(raw.foodName || "").trim();
  if (!foodId || !name) return null;

  const nutrients: NutrientMap = {};
  const caloriesObj = raw.calories as Record<string, unknown> | undefined;
  const kcal = num(caloriesObj?.quantity);
  if (kcal !== undefined) {
    nutrients.calories = kcal;
  }

  let vitARae: number | undefined;
  let vitARe: number | undefined;
  let vitK: number | undefined;
  let vitK1: number | undefined;
  let sodiumMg: number | undefined;
  let saltG: number | undefined;

  const constituents = Array.isArray(raw.constituents) ? raw.constituents : [];
  for (const entry of constituents) {
    if (!entry || typeof entry !== "object") continue;
    const c = entry as Record<string, unknown>;
    const id = String(c.nutrientId || "");
    const q = rawNum(c.quantity);
    if (q === undefined) continue;

    if (id === "Vit A") {
      vitARae = roundNutrient(q);
      continue;
    }
    if (id === "Vit A RE") {
      vitARe = roundNutrient(q);
      continue;
    }
    if (id === "VITK") {
      vitK = roundNutrient(q);
      continue;
    }
    if (id === "VITK1") {
      vitK1 = roundNutrient(q);
      continue;
    }
    if (id === "Na") {
      sodiumMg = roundNutrient(q);
      continue;
    }
    if (id === "NaCl") {
      saltG = q;
      continue;
    }

    const mappedKey = MATVARETABELLEN_CONSTITUENT_MAP[id];
    if (!mappedKey) continue;
    if (q > 0 || CORE_MACRO_KEYS.has(mappedKey)) {
      nutrients[mappedKey] = roundNutrient(q);
    }
  }

  const vitA = vitARae ?? vitARe;
  if (vitA !== undefined && vitA > 0) nutrients.vitaminA = vitA;

  const vitaminK = vitK ?? vitK1;
  if (vitaminK !== undefined && vitaminK > 0) nutrients.vitaminK = vitaminK;

  if (sodiumMg !== undefined && sodiumMg > 0) {
    nutrients.sodium = sodiumMg;
  } else if (saltG !== undefined && saltG > 0) {
    nutrients.sodium = roundNutrient(saltG * 393.4);
  }

  let servingSizeG = 100;
  let servingLabel = "100g";
  const portions = Array.isArray(raw.portions) ? raw.portions : [];
  for (const entry of portions) {
    if (!entry || typeof entry !== "object") continue;
    const p = entry as Record<string, unknown>;
    const pUnit = String(p.unit || "").toLowerCase();
    const pQty = rawNum(p.quantity);
    if (pUnit === "g" && pQty !== undefined && pQty > 0) {
      servingSizeG = roundNutrient(pQty);
      const pName = String(p.portionName || "portion").trim();
      servingLabel = `${pName} (${servingSizeG}g)`;
      break;
    }
  }

  return {
    externalId: `nordic:${foodId}`,
    name,
    source: "nordic",
    servingSizeG,
    servingLabel,
    nutrientsPer100g: nutrients,
  };
}

const FI_TO_EN_FOOD_TERMS: Record<string, string> = {
  lohi: "salmon",
  kirjolohi: "rainbow trout",
  kana: "chicken",
  broileri: "chicken",
  nauta: "beef",
  naudan: "beef",
  naudanliha: "beef",
  jauheliha: "minced",
  porsas: "pork",
  sika: "pork",
  kalkkuna: "turkey",
  lammas: "lamb",
  poro: "reindeer",
  peruna: "potato",
  bataatti: "sweet potato",
  kaura: "oat",
  kaurahiutale: "oat",
  riisi: "rice",
  ruis: "rye",
  ruisleipa: "rye bread",
  vehna: "wheat",
  ohra: "barley",
  pasta: "pasta",
  maito: "milk",
  kevytmaito: "semi-skimmed milk",
  rasvaton: "skimmed",
  rahka: "quark",
  maitorahka: "quark",
  raejuusto: "cottage cheese",
  juusto: "cheese",
  voi: "butter",
  kerma: "cream",
  kananmuna: "egg",
  muna: "egg",
  parsakaali: "broccoli",
  kukkakaali: "cauliflower",
  pinaatti: "spinach",
  porkkana: "carrot",
  tomaatti: "tomato",
  kurkku: "cucumber",
  omena: "apple",
  banaani: "banana",
  mustikka: "blueberry",
  mansikka: "strawberry",
  puolukka: "lingonberry",
  vadelma: "raspberry",
  lakka: "cloudberry",
  manteli: "almond",
  maapahkina: "peanut",
  maapahkinavoi: "peanut butter",
  saksanpahkina: "walnut",
  pahkina: "nut",
  tonnikala: "tuna",
  silakka: "herring",
  silli: "herring",
  turska: "cod",
  katkarapu: "shrimp",
  kala: "fish",
  linssi: "lentil",
  papu: "bean",
  herne: "pea",
  kikherne: "chickpea",
  leipa: "bread",
  oliivioljy: "olive oil",
  rypsioljy: "rapeseed oil",
  hunaja: "honey",
  suklaa: "chocolate",
  kahvi: "coffee",
  tee: "tea",
  jogurtti: "yogurt",
  piima: "buttermilk",
  kinkku: "ham",
  makkara: "sausage",
  pekoni: "bacon",
  avokado: "avocado",
  sipuli: "onion",
  valkosipuli: "garlic",
  paprika: "sweet pepper",
  kaali: "cabbage",
  sieni: "mushroom",
  appelsiini: "orange",
  viinirypale: "grape",
  paaryna: "pear",
  sitruuna: "lemon",
  tofu: "tofu",
  kaurajuoma: "oat drink",
  sokeri: "sugar",
  suola: "salt",
  riisipuuro: "rice porridge",
  kaurapuuro: "oat porridge",
};

/**
 * Normalizes a query and expands common Finnish food words to English
 * equivalents so Matvaretabellen's English dataset matches FI searches.
 */
export function translateFinnishFoodQuery(query: string): string[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];

  const tokens = norm.split(/\s+/).filter(Boolean);
  const terms = new Set<string>([norm]);

  const translatedTokens = tokens.map((t) => {
    if (FI_TO_EN_FOOD_TERMS[t]) return FI_TO_EN_FOOD_TERMS[t];
    // Handle common Finnish compound suffixes/prefixes gently
    for (const [fi, en] of Object.entries(FI_TO_EN_FOOD_TERMS)) {
      if (t.length > fi.length + 1 && (t.startsWith(fi) || t.endsWith(fi))) {
        return en;
      }
    }
    return t;
  });

  const translatedPhrase = translatedTokens.join(" ").trim();
  if (translatedPhrase && translatedPhrase !== norm) {
    terms.add(translatedPhrase);
  }
  for (const t of translatedTokens) {
    if (t.length >= 2) terms.add(t);
  }

  return Array.from(terms);
}

async function loadNordicFoodsCache(): Promise<CachedNordicItem[]> {
  if (nordicCache && Date.now() - nordicCache.fetchedAt < NORDIC_CACHE_TTL_MS) {
    return nordicCache.items;
  }
  if (nordicInFlight) return nordicInFlight;

  nordicInFlight = (async () => {
    try {
      const res = await fetch(MATVARETABELLEN_URL, {
        headers: { "User-Agent": "LIFTER/1.0 (personal nutrition tracker)" },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return nordicCache?.items ?? [];
      const data = await res.json();
      const foods = Array.isArray(data?.foods) ? data.foods : [];
      const items: CachedNordicItem[] = [];
      for (const raw of foods) {
        if (!raw || typeof raw !== "object") continue;
        const mapped = mapMatvaretabellenFood(raw as Record<string, unknown>);
        if (!mapped) continue;
        const keywords = Array.isArray((raw as Record<string, unknown>).searchKeywords)
          ? ((raw as Record<string, unknown>).searchKeywords as unknown[]).map(String).join(" ")
          : "";
        const nameNorm = normalizeSearchText(mapped.name);
        items.push({
          result: mapped,
          nameNorm,
          haystack: normalizeSearchText(`${mapped.name} ${keywords}`),
        });
      }
      if (items.length > 0) {
        nordicCache = { items, fetchedAt: Date.now() };
      }
      return items;
    } catch {
      return nordicCache?.items ?? [];
    } finally {
      nordicInFlight = null;
    }
  })();

  return nordicInFlight;
}

export async function searchNordicFoods(
  query: string,
  limit = 6
): Promise<ExternalFoodResult[]> {
  const candidates = translateFinnishFoodQuery(query);
  if (candidates.length === 0) return [];

  const items = await loadNordicFoodsCache();
  if (items.length === 0) return [];

  const primaryTerms = candidates.filter((t) => !t.includes(" "));
  const phraseTerms = candidates.filter((t) => t.includes(" "));

  const scored: Array<{ score: number; item: ExternalFoodResult }> = [];
  for (const entry of items) {
    let score = 0;

    for (const phrase of phraseTerms) {
      if (entry.nameNorm === phrase) score += 100;
      else if (entry.nameNorm.startsWith(phrase)) score += 60;
      else if (entry.nameNorm.includes(phrase)) score += 40;
      else if (entry.haystack.includes(phrase)) score += 20;
    }

    let tokenHits = 0;
    for (const tok of primaryTerms) {
      if (entry.nameNorm === tok) {
        score += 90;
        tokenHits++;
      } else if (entry.nameNorm.startsWith(`${tok},`) || entry.nameNorm.startsWith(`${tok} `)) {
        score += 55;
        tokenHits++;
      } else if (entry.nameNorm.includes(tok)) {
        score += 25;
        tokenHits++;
      } else if (entry.haystack.includes(tok)) {
        score += 10;
        tokenHits++;
      }
    }

    if (tokenHits > 1) score += tokenHits * 10;
    if (score > 0) {
      // Slight preference for concise canonical names (e.g. "Salmon, raw" over long recipes)
      score += Math.max(0, 12 - entry.nameNorm.length / 8);
      scored.push({ score, item: entry.result });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

/* -------------------------------------------------------------------------- */
/*  Live S-Kaupat (S-ryhmä) Barcode Lookup                                    */
/* -------------------------------------------------------------------------- */

export interface SKaupatNutrientGroup {
  referenceQuantity?: string | null;
  nutrients?: Array<{ name?: string | null; value?: string | null }> | null;
}

type CanonicalUnit = "g" | "mg" | "ug";

interface FinnishNutrientRule {
  match: string[];
  key: string;
  unit: CanonicalUnit;
}

// Ordered specifically before generic substrings (e.g. b12 before b1/b2, tyydyttyneitä before rasva).
const SKAUPAT_NUTRIENT_RULES: FinnishNutrientRule[] = [
  { match: ["tyydyttyne"], key: "saturatedFat", unit: "g" },
  { match: ["kertatyydyttym"], key: "monounsaturatedFat", unit: "g" },
  { match: ["monityydyttym"], key: "polyunsaturatedFat", unit: "g" },
  { match: ["transrasva", "trans-rasva"], key: "transFat", unit: "g" },
  { match: ["omega-3", "omega 3"], key: "omega3", unit: "g" },
  { match: ["omega-6", "omega 6"], key: "omega6", unit: "g" },
  { match: ["kolesteroli"], key: "cholesterol", unit: "mg" },
  { match: ["sokereita", "sokeria", "sokeri"], key: "sugars", unit: "g" },
  { match: ["hiilihydraatti", "hiilihydraattia", "hiilihydraatit"], key: "carbs", unit: "g" },
  { match: ["ravintokuitu", "kuitu"], key: "fiber", unit: "g" },
  { match: ["proteiini"], key: "protein", unit: "g" },
  { match: ["rasvaa", "rasva"], key: "fat", unit: "g" },
  // Vitamins (specific numbers before shorter ones!)
  { match: ["b12-vitamiini", "b12 vitamiini", "kobalamiini"], key: "vitaminB12", unit: "ug" },
  { match: ["b6-vitamiini", "b6 vitamiini", "pyridoksiini"], key: "vitaminB6", unit: "mg" },
  { match: ["b7-vitamiini", "b7 vitamiini", "biotiini"], key: "vitaminB7", unit: "ug" },
  { match: ["b9-vitamiini", "b9 vitamiini", "foolihappo", "folaatti"], key: "vitaminB9", unit: "ug" },
  { match: ["b5-vitamiini", "b5 vitamiini", "pantoteenihappo"], key: "vitaminB5", unit: "mg" },
  { match: ["b3-vitamiini", "b3 vitamiini", "niasiini"], key: "vitaminB3", unit: "mg" },
  { match: ["b2-vitamiini", "b2 vitamiini", "riboflaviini"], key: "vitaminB2", unit: "mg" },
  { match: ["b1-vitamiini", "b1 vitamiini", "tiamiini"], key: "vitaminB1", unit: "mg" },
  { match: ["a-vitamiini", "a vitamiini"], key: "vitaminA", unit: "ug" },
  { match: ["c-vitamiini", "c vitamiini"], key: "vitaminC", unit: "mg" },
  { match: ["d-vitamiini", "d vitamiini"], key: "vitaminD", unit: "ug" },
  { match: ["e-vitamiini", "e vitamiini"], key: "vitaminE", unit: "mg" },
  { match: ["k-vitamiini", "k vitamiini"], key: "vitaminK", unit: "ug" },
  { match: ["koliini"], key: "choline", unit: "mg" },
  // Minerals
  { match: ["kalsium"], key: "calcium", unit: "mg" },
  { match: ["rauta"], key: "iron", unit: "mg" },
  { match: ["magnesium"], key: "magnesium", unit: "mg" },
  { match: ["fosfori"], key: "phosphorus", unit: "mg" },
  { match: ["kalium"], key: "potassium", unit: "mg" },
  { match: ["sinkki"], key: "zinc", unit: "mg" },
  { match: ["kupari"], key: "copper", unit: "mg" },
  { match: ["mangaani"], key: "manganese", unit: "mg" },
  { match: ["seleeni"], key: "selenium", unit: "ug" },
  { match: ["jodi"], key: "iodine", unit: "ug" },
  { match: ["kofeiini"], key: "caffeine", unit: "mg" },
];

function cleanNumericString(raw: string): string {
  return raw
    .replace(/[\u00A0\u202F\u2009\s]+/g, "")
    .replace(",", ".")
    .replace(/^[<>~≤≥]+/, "");
}

function parseValueWithUnit(
  valueStr: string,
  targetUnit: CanonicalUnit
): number | undefined {
  const cleaned = valueStr.replace(/[\u00A0\u202F\u2009]/g, " ").trim();
  const match = cleaned.match(/([0-9][0-9\s.,]*)\s*(µg|μg|ug|mg|g)\b/i);
  if (!match) return undefined;

  const numVal = Number(cleanNumericString(match[1]));
  if (!Number.isFinite(numVal) || numVal < 0) return undefined;

  const unitRaw = match[2].toLowerCase();
  const sourceUnit: CanonicalUnit =
    unitRaw === "µg" || unitRaw === "μg" || unitRaw === "ug"
      ? "ug"
      : unitRaw === "mg"
      ? "mg"
      : "g";

  const factorMap: Record<CanonicalUnit, number> = {
    g: 1,
    mg: 1e-3,
    ug: 1e-6,
  };
  const grams = numVal * factorMap[sourceUnit];
  return grams / factorMap[targetUnit];
}

function parseEnergyKcal(valueStr: string): number | undefined {
  const cleaned = valueStr.replace(/[\u00A0\u202F\u2009]/g, " ").trim();
  const kcalMatch = cleaned.match(/([0-9][0-9\s.,]*)\s*kcal\b/i);
  if (kcalMatch) {
    const val = Number(cleanNumericString(kcalMatch[1]));
    if (Number.isFinite(val) && val >= 0) return val;
  }
  const kjMatch = cleaned.match(/([0-9][0-9\s.,]*)\s*kJ\b/i);
  if (kjMatch) {
    const val = Number(cleanNumericString(kjMatch[1]));
    if (Number.isFinite(val) && val >= 0) return val / 4.184;
  }
  return undefined;
}

export function mapSKaupatNutrients(groups: SKaupatNutrientGroup[]): NutrientMap {
  if (!Array.isArray(groups) || groups.length === 0) return {};

  // Prefer groups declared per 100 g / 100 ml
  const isPer100 = (ref: string | null | undefined) =>
    Boolean(ref && /^\s*100\s*(g|ml)\b/i.test(ref.replace(/\u00A0/g, " ")));

  let selectedGroups = groups.filter((g) => isPer100(g?.referenceQuantity));
  let scaleFactor = 1;

  if (selectedGroups.length === 0) {
    for (const g of groups) {
      const ref = (g?.referenceQuantity || "").replace(/\u00A0/g, " ").trim();
      const m = ref.match(/^([0-9][0-9.,]*)\s*(g|ml)\b/i);
      if (m) {
        const refAmt = Number(cleanNumericString(m[1]));
        if (Number.isFinite(refAmt) && refAmt > 0) {
          selectedGroups = [g];
          scaleFactor = 100 / refAmt;
          break;
        }
      }
    }
  }

  if (selectedGroups.length === 0) {
    selectedGroups = groups;
  }

  const out: NutrientMap = {};
  let sodiumMg: number | undefined;
  let saltG: number | undefined;

  for (const group of selectedGroups) {
    const list = Array.isArray(group?.nutrients) ? group.nutrients : [];
    for (const item of list) {
      const rawName = String(item?.name || "").trim();
      const rawValue = String(item?.value || "").trim();
      if (!rawName || !rawValue) continue;

      const label = rawName.toLowerCase();
      if (label.includes("energia")) {
        const kcal = parseEnergyKcal(rawValue);
        if (kcal !== undefined && out.calories === undefined) {
          out.calories = roundNutrient(kcal * scaleFactor);
        }
        continue;
      }

      if (label.includes("natrium")) {
        const val = parseValueWithUnit(rawValue, "mg");
        if (val !== undefined) sodiumMg = roundNutrient(val * scaleFactor);
        continue;
      }

      if (label.includes("suola")) {
        const val = parseValueWithUnit(rawValue, "g");
        if (val !== undefined) saltG = val * scaleFactor;
        continue;
      }

      for (const rule of SKAUPAT_NUTRIENT_RULES) {
        if (rule.match.some((m) => label.includes(m))) {
          const val = parseValueWithUnit(rawValue, rule.unit);
          if (val !== undefined) {
            const scaled = roundNutrient(val * scaleFactor);
            if (scaled > 0 || CORE_MACRO_KEYS.has(rule.key)) {
              out[rule.key] = scaled;
            }
          }
          break;
        }
      }
    }
  }

  if (sodiumMg !== undefined && sodiumMg > 0) {
    out.sodium = sodiumMg;
  } else if (saltG !== undefined && saltG > 0) {
    out.sodium = roundNutrient(saltG * 393.4);
  }

  return out;
}

export function parseSKaupatHtml(
  html: string,
  barcode: string
): ExternalFoodResult | null {
  const clean = barcode.replace(/[^0-9A-Za-z]/g, "");
  if (!clean || !html) return null;

  const match = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  );
  if (!match) return null;

  try {
    const data = JSON.parse(match[1]) as Record<string, unknown>;
    const props = data?.props as Record<string, unknown> | undefined;
    const pageProps = props?.pageProps as Record<string, unknown> | undefined;
    const apolloState = pageProps?.apolloState as Record<string, unknown> | undefined;
    if (!apolloState || typeof apolloState !== "object") return null;

    const productEntries = Object.entries(apolloState).filter(
      ([k, v]) => k.startsWith("Product:") && v && typeof v === "object"
    );
    if (productEntries.length === 0) return null;

    let prod: Record<string, unknown> | null = null;
    for (const [, val] of productEntries) {
      const obj = val as Record<string, unknown>;
      if (String(obj.ean || "").trim() === clean) {
        prod = obj;
        break;
      }
    }
    if (!prod) {
      const fallback = productEntries.find(([, val]) => {
        const obj = val as Record<string, unknown>;
        return Boolean(obj.name && obj.productDetails);
      });
      if (fallback) prod = fallback[1] as Record<string, unknown>;
    }
    if (!prod) return null;

    const name = String(prod.name || "").replace(/\u00A0/g, " ").trim();
    if (!name) return null;

    const brandRaw = prod.brandName ? String(prod.brandName).trim() : "";
    const details = prod.productDetails as Record<string, unknown> | undefined;
    const nutrientGroups = Array.isArray(details?.nutrients)
      ? (details.nutrients as SKaupatNutrientGroup[])
      : [];

    const nutrientsPer100g = mapSKaupatNutrients(nutrientGroups);

    return {
      externalId: `skaupat:${clean}`,
      name,
      brand: brandRaw || undefined,
      barcode: clean,
      source: "skaupat",
      servingSizeG: 100,
      servingLabel: "100g",
      nutrientsPer100g,
      hasEmptyNutriments: Object.keys(nutrientsPer100g).length === 0,
    };
  } catch {
    return null;
  }
}

export async function lookupSKaupatBarcode(
  barcode: string
): Promise<ExternalFoodResult | null> {
  const clean = barcode.replace(/[^0-9A-Za-z]/g, "");
  if (!clean) return null;

  try {
    const res = await fetch(
      `https://www.s-kaupat.fi/tuote/-/${encodeURIComponent(clean)}`,
      {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; LIFTER/1.0)" },
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const html = await res.text();
    return parseSKaupatHtml(html, clean);
  } catch {
    return null;
  }
}
