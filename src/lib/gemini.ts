import { GoogleGenAI } from "@google/genai";
import { NUTRIENT_CATALOG, type NutrientMap, roundNutrient } from "./nutrients";

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to your .env file to enable Gemini AI nutrition lookup and photo scanning."
    );
  }
  return new GoogleGenAI({ apiKey });
}

function getModel(): string {
  return process.env.GEMINI_MODEL || "gemini-helium";
}

function buildNutrientPropertiesSchema() {
  const props: Record<string, { type: string; description: string }> = {};
  for (const n of NUTRIENT_CATALOG) {
    if (n.category === "custom") continue;
    props[n.key] = {
      type: "number",
      description: `${n.name} per 100g in ${n.unit}`,
    };
  }
  return props;
}

function sanitizeNutrients(raw: Record<string, unknown> | undefined): NutrientMap {
  const out: NutrientMap = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) {
      out[k] = roundNutrient(n);
    }
  }
  return out;
}

export interface GeminiFoodEstimate {
  name: string;
  brand?: string;
  servingSizeG: number;
  servingLabel: string;
  notes: string;
  nutrientsPer100g: NutrientMap;
}

export interface GeminiPlatedMealItem {
  name: string;
  estimatedGrams: number;
  nutrientsPer100g: NutrientMap;
}

export interface GeminiMealEstimate {
  mealName: string;
  notes: string;
  items: GeminiPlatedMealItem[];
}

export async function estimateIngredientByName(
  name: string,
  barcode?: string
): Promise<GeminiFoodEstimate> {
  const ai = getClient();
  const schema = {
    type: "object",
    properties: {
      name: { type: "string", description: "Bilingual name in 'English Name / Suomalainen nimi' format." },
      brand: { type: "string", description: "Brand name if applicable, else empty string." },
      servingSizeG: { type: "number", description: "Typical serving size in grams." },
      servingLabel: { type: "string", description: "Human label e.g. '1 scoop (30g)' or '100g'." },
      notes: { type: "string", description: "Short note about estimation confidence or assumptions." },
      nutrientsPer100g: {
        type: "object",
        properties: buildNutrientPropertiesSchema(),
        required: ["calories", "protein", "carbs", "fat"],
      },
    },
    required: ["name", "servingSizeG", "servingLabel", "notes", "nutrientsPer100g"],
  };

  const prompt = [
    `Provide a realistic, comprehensive nutrition profile PER 100 GRAMS for: "${name}".`,
    barcode ? `Barcode context (if known): ${barcode}.` : "",
    "Use standard European/Nordic (NNR) / USDA food composition reference values.",
    "Always format the `name` field bilingually as 'English Name / Suomalainen nimi' (e.g., 'Karelian Pie / Karjalanpiirakka').",
    "Include calories (kcal), protein, carbs, fiber, sugars, fat breakdown (saturatedFat, monounsaturatedFat, polyunsaturatedFat, transFat, omega3, omega6, cholesterol in mg), vitamins (A/D/K/B7/B9/B12 in µg; C/E/B1/B2/B3/B5/B6/choline in mg), minerals (selenium/iodine in µg; others in mg), and all 9 essential amino acids in g.",
    "Return strictly valid JSON matching the schema.",
  ]
    .filter(Boolean)
    .join("\n");

  const interaction = await ai.interactions.create({
    model: getModel(),
    store: false,
    input: prompt,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });

  const parsed = JSON.parse(interaction.output_text || "{}");
  return {
    name: String(parsed.name || name),
    brand: parsed.brand ? String(parsed.brand) : undefined,
    servingSizeG: Number(parsed.servingSizeG) > 0 ? Number(parsed.servingSizeG) : 100,
    servingLabel: String(parsed.servingLabel || "100g"),
    notes: String(parsed.notes || "Estimated by Gemini."),
    nutrientsPer100g: sanitizeNutrients(parsed.nutrientsPer100g),
  };
}

export async function scanNutritionLabel(
  imageBase64: string,
  mimeType: string
): Promise<GeminiFoodEstimate> {
  const ai = getClient();
  const schema = {
    type: "object",
    properties: {
      name: { type: "string", description: "Product name read from package if visible." },
      brand: { type: "string", description: "Brand name if visible." },
      servingSizeG: { type: "number", description: "Serving size in grams (default 100)." },
      servingLabel: { type: "string", description: "Serving label e.g. '100g' or '1 bar (55g)'." },
      notes: { type: "string", description: "Note what was read directly vs estimated." },
      nutrientsPer100g: {
        type: "object",
        properties: buildNutrientPropertiesSchema(),
        required: ["calories", "protein", "carbs", "fat"],
      },
    },
    required: ["name", "servingSizeG", "servingLabel", "notes", "nutrientsPer100g"],
  };

  const interaction = await ai.interactions.create({
    model: getModel(),
    store: false,
    input: [
      {
        type: "text",
        text: "Read this nutrition label photo carefully and convert all values to PER 100 GRAMS. Format `name` bilingually as 'English Name / Suomalainen nimi'. Convert European salt (g) to sodium (mg) using salt_g * 393.4 if sodium isn't listed directly. Fill calories (kcal), macros, fats, vitamins, minerals, and amino acids if visible or reliably inferred from the ingredient list. Clearly note any estimated fields.",
      },
      {
        type: "image",
        data: imageBase64,
        mime_type: (mimeType || "image/jpeg") as
          | "image/jpeg"
          | "image/png"
          | "image/webp"
          | "image/heic"
          | "image/heif",
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });

  const parsed = JSON.parse(interaction.output_text || "{}");
  return {
    name: String(parsed.name || "Scanned Product"),
    brand: parsed.brand ? String(parsed.brand) : undefined,
    servingSizeG: Number(parsed.servingSizeG) > 0 ? Number(parsed.servingSizeG) : 100,
    servingLabel: String(parsed.servingLabel || "100g"),
    notes: String(parsed.notes || "Extracted from nutrition label photo."),
    nutrientsPer100g: sanitizeNutrients(parsed.nutrientsPer100g),
  };
}

export async function estimatePlatedMeal(
  imageBase64: string,
  mimeType: string,
  userHint?: string
): Promise<GeminiMealEstimate> {
  const ai = getClient();
  const schema = {
    type: "object",
    properties: {
      mealName: { type: "string", description: "Concise name for the plated meal." },
      notes: { type: "string", description: "Portion assumptions and confidence note." },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            estimatedGrams: { type: "number" },
            nutrientsPer100g: {
              type: "object",
              properties: buildNutrientPropertiesSchema(),
              required: ["calories", "protein", "carbs", "fat"],
            },
          },
          required: ["name", "estimatedGrams", "nutrientsPer100g"],
        },
      },
    },
    required: ["mealName", "notes", "items"],
  };

  const promptText = [
    "Identify each distinct food item on this plate, estimate its realistic weight in grams, and provide its full nutrient profile PER 100 GRAMS (macros, fats including omega-3/6, vitamins, minerals, and essential amino acids). Format each item's `name` bilingually as 'English Name / Suomalainen nimi'.",
    userHint ? `Additional hint from the user: "${userHint}"` : "",
    "Be realistic about portion sizes and note any cooking oils/sauces assumed.",
  ]
    .filter(Boolean)
    .join("\n");

  const interaction = await ai.interactions.create({
    model: getModel(),
    store: false,
    input: [
      { type: "text", text: promptText },
      {
        type: "image",
        data: imageBase64,
        mime_type: (mimeType || "image/jpeg") as
          | "image/jpeg"
          | "image/png"
          | "image/webp"
          | "image/heic"
          | "image/heif",
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });

  const parsed = JSON.parse(interaction.output_text || "{}");
  const items: GeminiPlatedMealItem[] = Array.isArray(parsed.items)
    ? parsed.items.map((it: Record<string, unknown>) => ({
        name: String(it.name || "Food item"),
        estimatedGrams: Number(it.estimatedGrams) > 0 ? Number(it.estimatedGrams) : 100,
        nutrientsPer100g: sanitizeNutrients(it.nutrientsPer100g as Record<string, unknown>),
      }))
    : [];

  return {
    mealName: String(parsed.mealName || "Estimated Meal"),
    notes: String(parsed.notes || "Portions estimated by Gemini — review before logging."),
    items,
  };
}
