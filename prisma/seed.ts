import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { NUTRIENT_CATALOG, type NutrientMap } from "../src/lib/nutrients";
import { EXTRA_SEED_FOODS } from "./seed-foods";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

interface SeedFood {
  name: string;
  brand?: string;
  servingSizeG: number;
  servingLabel: string;
  nutrients: NutrientMap;
}

/**
 * Staple European/Nordic whole foods & gym staples (per 100g).
 * Includes rich macro, fat (incl. omega-3/6), vitamin, mineral, and essential amino acid profiles.
 */
const SEED_FOODS: SeedFood[] = [
  {
    name: "Chicken Breast (Raw)",
    servingSizeG: 200,
    servingLabel: "1 fillet (200g)",
    nutrients: {
      calories: 120, protein: 22.5, carbs: 0, fiber: 0, sugars: 0, fat: 2.6,
      saturatedFat: 0.6, monounsaturatedFat: 0.7, polyunsaturatedFat: 0.4, transFat: 0,
      omega3: 0.04, omega6: 0.3, cholesterol: 73,
      vitaminB3: 10.3, vitaminB5: 1.5, vitaminB6: 0.8, vitaminB12: 0.2, choline: 85,
      calcium: 5, iron: 0.4, magnesium: 28, phosphorus: 213, potassium: 334, sodium: 45, zinc: 0.7, selenium: 22.8,
      histidine: 0.8, isoleucine: 1.1, leucine: 1.8, lysine: 2.0, methionine: 0.6, phenylalanine: 0.9, threonine: 1.0, tryptophan: 0.27, valine: 1.2,
    },
  },
  {
    name: "Atlantic Salmon (Raw)",
    servingSizeG: 150,
    servingLabel: "1 fillet (150g)",
    nutrients: {
      calories: 208, protein: 20.4, carbs: 0, fiber: 0, sugars: 0, fat: 13.4,
      saturatedFat: 3.1, monounsaturatedFat: 3.8, polyunsaturatedFat: 3.9, transFat: 0,
      omega3: 2.5, omega6: 0.9, cholesterol: 55,
      vitaminA: 12, vitaminD: 11.1, vitaminE: 3.5, vitaminB1: 0.2, vitaminB2: 0.4, vitaminB3: 7.9, vitaminB5: 1.7, vitaminB6: 0.9, vitaminB12: 3.2, choline: 79,
      calcium: 9, iron: 0.3, magnesium: 27, phosphorus: 240, potassium: 363, sodium: 59, zinc: 0.4, selenium: 36.5, iodine: 25,
      histidine: 0.6, isoleucine: 0.9, leucine: 1.7, lysine: 1.9, methionine: 0.6, phenylalanine: 0.8, threonine: 0.9, tryptophan: 0.23, valine: 1.1,
    },
  },
  {
    name: "Whole Eggs",
    servingSizeG: 60,
    servingLabel: "1 large egg (60g)",
    nutrients: {
      calories: 143, protein: 12.6, carbs: 0.7, fiber: 0, sugars: 0.4, fat: 9.5,
      saturatedFat: 3.1, monounsaturatedFat: 3.7, polyunsaturatedFat: 1.9, transFat: 0,
      omega3: 0.1, omega6: 1.1, cholesterol: 372,
      vitaminA: 160, vitaminD: 2.0, vitaminE: 1.1, vitaminB2: 0.46, vitaminB5: 1.5, vitaminB7: 20, vitaminB9: 47, vitaminB12: 0.9, choline: 294,
      calcium: 56, iron: 1.75, magnesium: 12, phosphorus: 198, potassium: 138, sodium: 142, zinc: 1.3, selenium: 30.7, iodine: 48,
      histidine: 0.31, isoleucine: 0.67, leucine: 1.09, lysine: 0.91, methionine: 0.38, phenylalanine: 0.68, threonine: 0.56, tryptophan: 0.17, valine: 0.86,
    },
  },
  {
    name: "Rolled Oats",
    servingSizeG: 80,
    servingLabel: "1 bowl (80g)",
    nutrients: {
      calories: 389, protein: 16.9, carbs: 66.3, fiber: 10.6, sugars: 0, fat: 6.9,
      saturatedFat: 1.2, monounsaturatedFat: 2.2, polyunsaturatedFat: 2.5, transFat: 0,
      omega3: 0.11, omega6: 2.4, cholesterol: 0,
      vitaminB1: 0.76, vitaminB2: 0.14, vitaminB3: 0.96, vitaminB5: 1.35, vitaminB6: 0.12, vitaminB9: 56,
      calcium: 54, iron: 4.7, magnesium: 177, phosphorus: 523, potassium: 429, sodium: 2, zinc: 4.0, copper: 0.63, manganese: 4.9, selenium: 28.9,
      histidine: 0.4, isoleucine: 0.69, leucine: 1.28, lysine: 0.7, methionine: 0.31, phenylalanine: 0.9, threonine: 0.58, tryptophan: 0.23, valine: 0.94,
    },
  },
  {
    name: "Whey Protein Isolate",
    servingSizeG: 30,
    servingLabel: "1 scoop (30g)",
    nutrients: {
      calories: 373, protein: 88, carbs: 2.5, fiber: 0, sugars: 1.5, fat: 1.2,
      saturatedFat: 0.7, monounsaturatedFat: 0.3, polyunsaturatedFat: 0.1, transFat: 0,
      omega3: 0.02, omega6: 0.05, cholesterol: 25,
      calcium: 450, iron: 0.5, magnesium: 60, phosphorus: 320, potassium: 480, sodium: 210, zinc: 1.0,
      histidine: 1.5, isoleucine: 5.5, leucine: 9.8, lysine: 8.3, methionine: 1.9, phenylalanine: 2.7, threonine: 5.8, tryptophan: 1.6, valine: 5.1,
    },
  },
  {
    name: "Skyr (Plain, Low Fat)",
    servingSizeG: 200,
    servingLabel: "1 cup (200g)",
    nutrients: {
      calories: 63, protein: 11.0, carbs: 4.0, fiber: 0, sugars: 3.8, fat: 0.2,
      saturatedFat: 0.1, monounsaturatedFat: 0, polyunsaturatedFat: 0, transFat: 0,
      cholesterol: 5,
      vitaminB2: 0.2, vitaminB12: 0.6,
      calcium: 115, phosphorus: 130, potassium: 150, sodium: 45, zinc: 0.5, iodine: 22,
      histidine: 0.32, isoleucine: 0.6, leucine: 1.1, lysine: 0.9, methionine: 0.3, phenylalanine: 0.55, threonine: 0.48, tryptophan: 0.15, valine: 0.72,
    },
  },
  {
    name: "Ground Beef (10% Fat, Raw)",
    servingSizeG: 150,
    servingLabel: "1 portion (150g)",
    nutrients: {
      calories: 176, protein: 20.0, carbs: 0, fiber: 0, sugars: 0, fat: 10.0,
      saturatedFat: 3.9, monounsaturatedFat: 4.2, polyunsaturatedFat: 0.4, transFat: 0.4,
      omega3: 0.04, omega6: 0.3, cholesterol: 65,
      vitaminB2: 0.16, vitaminB3: 4.8, vitaminB6: 0.36, vitaminB12: 2.2, choline: 72,
      calcium: 18, iron: 2.3, magnesium: 20, phosphorus: 180, potassium: 318, sodium: 66, zinc: 4.8, selenium: 18.5,
      histidine: 0.66, isoleucine: 0.9, leucine: 1.6, lysine: 1.7, methionine: 0.52, phenylalanine: 0.79, threonine: 0.82, tryptophan: 0.22, valine: 1.0,
    },
  },
  {
    name: "Jasmine Rice (Dry)",
    servingSizeG: 80,
    servingLabel: "80g dry (~240g cooked)",
    nutrients: {
      calories: 365, protein: 7.1, carbs: 80.0, fiber: 1.3, sugars: 0.1, fat: 0.7,
      saturatedFat: 0.2, monounsaturatedFat: 0.2, polyunsaturatedFat: 0.2, transFat: 0,
      vitaminB1: 0.07, vitaminB3: 1.6, vitaminB5: 1.0, vitaminB6: 0.16,
      calcium: 28, iron: 0.8, magnesium: 25, phosphorus: 115, potassium: 115, sodium: 5, zinc: 1.1, manganese: 1.1, selenium: 15,
      histidine: 0.17, isoleucine: 0.3, leucine: 0.59, lysine: 0.26, methionine: 0.17, phenylalanine: 0.38, threonine: 0.25, tryptophan: 0.08, valine: 0.43,
    },
  },
  {
    name: "Potatoes (Boiled, Skin On)",
    servingSizeG: 250,
    servingLabel: "250g serving",
    nutrients: {
      calories: 87, protein: 1.9, carbs: 20.1, fiber: 1.8, sugars: 0.9, fat: 0.1,
      vitaminC: 13, vitaminB3: 1.3, vitaminB6: 0.3, vitaminB9: 9,
      calcium: 5, iron: 0.3, magnesium: 22, phosphorus: 44, potassium: 379, sodium: 4, zinc: 0.3,
    },
  },
  {
    name: "Broccoli (Raw)",
    servingSizeG: 150,
    servingLabel: "150g serving",
    nutrients: {
      calories: 34, protein: 2.8, carbs: 6.6, fiber: 2.6, sugars: 1.7, fat: 0.4,
      omega3: 0.02, omega6: 0.02,
      vitaminA: 31, vitaminC: 89.2, vitaminE: 0.8, vitaminK: 102, vitaminB6: 0.18, vitaminB9: 63,
      calcium: 47, iron: 0.73, magnesium: 21, phosphorus: 66, potassium: 316, sodium: 33, zinc: 0.4,
    },
  },
  {
    name: "Spinach (Raw)",
    servingSizeG: 100,
    servingLabel: "100g serving",
    nutrients: {
      calories: 23, protein: 2.9, carbs: 3.6, fiber: 2.2, sugars: 0.4, fat: 0.4,
      omega3: 0.14, omega6: 0.03,
      vitaminA: 469, vitaminC: 28, vitaminE: 2.0, vitaminK: 483, vitaminB2: 0.19, vitaminB6: 0.2, vitaminB9: 194,
      calcium: 99, iron: 2.7, magnesium: 79, phosphorus: 49, potassium: 558, sodium: 79, zinc: 0.5, manganese: 0.9,
    },
  },
  {
    name: "Extra Virgin Olive Oil",
    servingSizeG: 14,
    servingLabel: "1 tbsp (14g)",
    nutrients: {
      calories: 884, protein: 0, carbs: 0, fiber: 0, sugars: 0, fat: 100,
      saturatedFat: 13.8, monounsaturatedFat: 73.0, polyunsaturatedFat: 10.5, transFat: 0,
      omega3: 0.76, omega6: 9.76, cholesterol: 0,
      vitaminE: 14.4, vitaminK: 60.2,
    },
  },
  {
    name: "Avocado",
    servingSizeG: 100,
    servingLabel: "1/2 avocado (100g)",
    nutrients: {
      calories: 160, protein: 2.0, carbs: 8.5, fiber: 6.7, sugars: 0.7, fat: 14.7,
      saturatedFat: 2.1, monounsaturatedFat: 9.8, polyunsaturatedFat: 1.8,
      omega3: 0.11, omega6: 1.69,
      vitaminC: 10, vitaminE: 2.1, vitaminK: 21, vitaminB5: 1.4, vitaminB6: 0.26, vitaminB9: 81,
      calcium: 12, iron: 0.55, magnesium: 29, phosphorus: 52, potassium: 485, sodium: 7, zinc: 0.64, copper: 0.19,
    },
  },
  {
    name: "Almonds",
    servingSizeG: 30,
    servingLabel: "1 handful (30g)",
    nutrients: {
      calories: 579, protein: 21.2, carbs: 21.6, fiber: 12.5, sugars: 4.4, fat: 49.9,
      saturatedFat: 3.8, monounsaturatedFat: 31.6, polyunsaturatedFat: 12.3,
      omega3: 0.01, omega6: 12.3,
      vitaminE: 25.6, vitaminB2: 1.14, vitaminB3: 3.6, vitaminB9: 44,
      calcium: 269, iron: 3.7, magnesium: 270, phosphorus: 481, potassium: 733, sodium: 1, zinc: 3.1, copper: 1.0, manganese: 2.2,
    },
  },
  {
    name: "Blueberries (Fresh/Frozen)",
    servingSizeG: 100,
    servingLabel: "100g serving",
    nutrients: {
      calories: 57, protein: 0.7, carbs: 14.5, fiber: 2.4, sugars: 10.0, fat: 0.3,
      vitaminC: 9.7, vitaminE: 0.6, vitaminK: 19.3,
      potassium: 77, manganese: 0.34,
    },
  },
  {
    name: "Banana",
    servingSizeG: 120,
    servingLabel: "1 medium banana (120g)",
    nutrients: {
      calories: 89, protein: 1.1, carbs: 22.8, fiber: 2.6, sugars: 12.2, fat: 0.3,
      vitaminC: 8.7, vitaminB6: 0.37, vitaminB9: 20,
      calcium: 5, iron: 0.26, magnesium: 27, phosphorus: 22, potassium: 358, sodium: 1, manganese: 0.27,
    },
  },
  {
    name: "Rye Bread (Nordic Whole Grain)",
    servingSizeG: 40,
    servingLabel: "1 slice (40g)",
    nutrients: {
      calories: 259, protein: 8.5, carbs: 48.3, fiber: 10.5, sugars: 2.8, fat: 2.0,
      saturatedFat: 0.3, polyunsaturatedFat: 0.8,
      vitaminB1: 0.28, vitaminB3: 2.0, vitaminB9: 42,
      calcium: 35, iron: 2.8, magnesium: 70, phosphorus: 185, potassium: 280, sodium: 440, zinc: 1.8, selenium: 18,
    },
  },
  {
    name: "Cottage Cheese (Low Fat 2%)",
    servingSizeG: 150,
    servingLabel: "150g serving",
    nutrients: {
      calories: 81, protein: 11.1, carbs: 3.4, fiber: 0, sugars: 2.7, fat: 2.3,
      saturatedFat: 1.2, cholesterol: 12,
      vitaminB2: 0.16, vitaminB12: 0.5,
      calcium: 91, phosphorus: 150, potassium: 104, sodium: 321, zinc: 0.4, selenium: 14,
      leucine: 1.15, isoleucine: 0.65, valine: 0.75, lysine: 0.9,
    },
  },
  {
    name: "Greek Yogurt (Full Fat)",
    servingSizeG: 200,
    servingLabel: "200g serving",
    nutrients: {
      calories: 97, protein: 9.0, carbs: 3.6, fiber: 0, sugars: 3.2, fat: 5.0,
      saturatedFat: 3.2, cholesterol: 15,
      vitaminA: 55, vitaminB2: 0.28, vitaminB12: 0.75,
      calcium: 100, phosphorus: 135, potassium: 141, sodium: 35, zinc: 0.5,
    },
  },
  {
    name: "Peanut Butter (Natural)",
    servingSizeG: 20,
    servingLabel: "1 tbsp (20g)",
    nutrients: {
      calories: 588, protein: 25.1, carbs: 20.0, fiber: 6.0, sugars: 9.2, fat: 50.4,
      saturatedFat: 10.3, monounsaturatedFat: 24.4, polyunsaturatedFat: 14.3,
      omega3: 0.08, omega6: 13.8,
      vitaminE: 9.1, vitaminB3: 13.1, vitaminB6: 0.54, vitaminB9: 74,
      calcium: 49, iron: 1.9, magnesium: 168, phosphorus: 358, potassium: 649, sodium: 17, zinc: 2.9, copper: 0.5, manganese: 1.7,
    },
  },
  {
    name: "Tuna (Canned in Water, Drained)",
    servingSizeG: 140,
    servingLabel: "1 can drained (140g)",
    nutrients: {
      calories: 116, protein: 25.5, carbs: 0, fiber: 0, sugars: 0, fat: 0.8,
      saturatedFat: 0.2, omega3: 0.24, cholesterol: 30,
      vitaminD: 2.0, vitaminB3: 13.3, vitaminB6: 0.35, vitaminB12: 3.0,
      calcium: 11, iron: 1.5, magnesium: 32, phosphorus: 163, potassium: 237, sodium: 338, zinc: 0.8, selenium: 80, iodine: 15,
      histidine: 1.9, isoleucine: 1.2, leucine: 2.1, lysine: 2.3, methionine: 0.76, phenylalanine: 1.0, threonine: 1.1, tryptophan: 0.29, valine: 1.3,
    },
  },
  {
    name: "Semi-Skimmed Milk (1.5%)",
    servingSizeG: 250,
    servingLabel: "1 glass (250ml)",
    nutrients: {
      calories: 46, protein: 3.5, carbs: 4.8, fiber: 0, sugars: 4.8, fat: 1.5,
      saturatedFat: 1.0, cholesterol: 6,
      vitaminD: 1.0, vitaminB2: 0.18, vitaminB12: 0.45,
      calcium: 120, phosphorus: 95, potassium: 155, sodium: 42, iodine: 16,
    },
  },
  {
    name: "Red Lentils (Dry)",
    servingSizeG: 80,
    servingLabel: "80g dry",
    nutrients: {
      calories: 358, protein: 23.9, carbs: 63.1, fiber: 10.8, sugars: 2.0, fat: 1.1,
      omega3: 0.1, omega6: 0.4,
      vitaminB1: 0.5, vitaminB6: 0.5, vitaminB9: 479,
      calcium: 35, iron: 6.5, magnesium: 47, phosphorus: 281, potassium: 677, sodium: 6, zinc: 3.3, copper: 0.75, manganese: 1.3,
    },
  },
  {
    name: "Walnuts",
    servingSizeG: 30,
    servingLabel: "1 handful (30g)",
    nutrients: {
      calories: 654, protein: 15.2, carbs: 13.7, fiber: 6.7, sugars: 2.6, fat: 65.2,
      saturatedFat: 6.1, monounsaturatedFat: 8.9, polyunsaturatedFat: 47.2,
      omega3: 9.08, omega6: 38.1,
      vitaminB6: 0.54, vitaminB9: 98,
      calcium: 98, iron: 2.9, magnesium: 158, phosphorus: 346, potassium: 441, sodium: 2, zinc: 3.1, copper: 1.6, manganese: 3.4,
    },
  },
  {
    name: "Dark Chocolate (85%)",
    servingSizeG: 20,
    servingLabel: "2 squares (20g)",
    nutrients: {
      calories: 598, protein: 7.8, carbs: 45.9, fiber: 10.9, sugars: 14.0, fat: 42.6,
      saturatedFat: 24.5, monounsaturatedFat: 12.8, polyunsaturatedFat: 1.3,
      iron: 11.9, magnesium: 228, phosphorus: 308, potassium: 715, sodium: 20, zinc: 3.3, copper: 1.8, caffeine: 80,
    },
  },
  {
    name: "Sweet Potato (Baked)",
    servingSizeG: 200,
    servingLabel: "1 medium (200g)",
    nutrients: {
      calories: 90, protein: 2.0, carbs: 20.7, fiber: 3.3, sugars: 6.5, fat: 0.2,
      vitaminA: 961, vitaminC: 19.6, vitaminB5: 0.9, vitaminB6: 0.29,
      calcium: 38, iron: 0.7, magnesium: 27, phosphorus: 54, potassium: 475, sodium: 36, manganese: 0.5,
    },
  },
  {
    name: "Sardines (in Olive Oil, Drained)",
    servingSizeG: 90,
    servingLabel: "1 tin drained (90g)",
    nutrients: {
      calories: 208, protein: 24.6, carbs: 0, fiber: 0, sugars: 0, fat: 11.5,
      saturatedFat: 1.5, omega3: 1.5, omega6: 3.5, cholesterol: 142,
      vitaminD: 4.8, vitaminB12: 8.9, vitaminB3: 5.2,
      calcium: 382, iron: 2.9, magnesium: 39, phosphorus: 490, potassium: 397, sodium: 307, zinc: 1.3, selenium: 52.7, iodine: 30,
    },
  },
  {
    name: "Coffee (Brewed Black)",
    servingSizeG: 240,
    servingLabel: "1 mug (240ml)",
    nutrients: {
      calories: 2, protein: 0.1, carbs: 0, fiber: 0, sugars: 0, fat: 0,
      potassium: 49, magnesium: 3, caffeine: 40, water: 99,
    },
  },
  // Additional everyday Finnish staples
  {
    name: "Low-Fat Quark",
    servingSizeG: 250,
    servingLabel: "1 tub (250g)",
    nutrients: {
      calories: 58, protein: 10.5, carbs: 3.5, fiber: 0, sugars: 3.5, fat: 0.2,
      saturatedFat: 0.1, water: 84,
      vitaminB2: 0.18, vitaminB12: 0.5,
      calcium: 110, phosphorus: 150, potassium: 145, sodium: 40, zinc: 0.5, iodine: 20,
      leucine: 1.05, isoleucine: 0.58, valine: 0.68, lysine: 0.85,
    },
  },
  {
    name: "Oat Drink (Fortified)",
    servingSizeG: 250,
    servingLabel: "1 glass (250ml)",
    nutrients: {
      calories: 46, protein: 1.0, carbs: 6.6, fiber: 0.8, sugars: 3.3, fat: 1.5,
      saturatedFat: 0.2, monounsaturatedFat: 0.8, polyunsaturatedFat: 0.5, water: 90,
      vitaminD: 1.5, vitaminB2: 0.21, vitaminB12: 0.38,
      calcium: 120, potassium: 140, sodium: 40, iodine: 22,
    },
  },
  {
    name: "Edam Cheese (17% Fat)",
    servingSizeG: 30,
    servingLabel: "2 slices (30g)",
    nutrients: {
      calories: 277, protein: 28.0, carbs: 0, fiber: 0, sugars: 0, fat: 17.0,
      saturatedFat: 10.6, cholesterol: 55, water: 52,
      vitaminA: 155, vitaminB2: 0.32, vitaminB12: 1.5,
      calcium: 840, phosphorus: 520, potassium: 90, sodium: 680, zinc: 4.0, selenium: 14, iodine: 30,
      leucine: 2.6, isoleucine: 1.5, valine: 1.8, lysine: 2.3,
    },
  },
  {
    name: "Carrot (Raw)",
    servingSizeG: 100,
    servingLabel: "1 large carrot (100g)",
    nutrients: {
      calories: 41, protein: 0.9, carbs: 9.6, fiber: 2.8, sugars: 4.7, fat: 0.2,
      water: 88,
      vitaminA: 835, vitaminC: 5.9, vitaminK: 13.2, vitaminB6: 0.14, vitaminB9: 19,
      calcium: 33, iron: 0.3, magnesium: 12, phosphorus: 35, potassium: 320, sodium: 69,
    },
  },
  {
    name: "Apple",
    servingSizeG: 150,
    servingLabel: "1 medium apple (150g)",
    nutrients: {
      calories: 52, protein: 0.3, carbs: 13.8, fiber: 2.4, sugars: 10.4, fat: 0.2,
      water: 86,
      vitaminC: 4.6, vitaminB6: 0.04, potassium: 107,
    },
  },
  {
    name: "Tomato",
    servingSizeG: 100,
    servingLabel: "1 medium tomato (100g)",
    nutrients: {
      calories: 18, protein: 0.9, carbs: 3.9, fiber: 1.2, sugars: 2.6, fat: 0.2,
      water: 95,
      vitaminA: 42, vitaminC: 13.7, vitaminK: 7.9, vitaminB9: 15,
      calcium: 10, magnesium: 11, potassium: 237, sodium: 5,
    },
  },
  {
    name: "Cucumber",
    servingSizeG: 100,
    servingLabel: "100g serving",
    nutrients: {
      calories: 15, protein: 0.7, carbs: 3.6, fiber: 0.5, sugars: 1.7, fat: 0.1,
      water: 95,
      vitaminC: 2.8, vitaminK: 16.4,
      calcium: 16, magnesium: 13, potassium: 147, sodium: 2,
    },
  },
];

interface SeedExercise {
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  imageUrl: string;
}

const SEED_EXERCISES: SeedExercise[] = [
  // Chest
  { name: "Barbell Bench Press", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "barbell", imageUrl: "/exercises/barbell-bench-press.svg" },
  { name: "Incline Dumbbell Press", primaryMuscle: "chest", secondaryMuscles: ["shoulders", "triceps"], equipment: "dumbbell", imageUrl: "/exercises/incline-dumbbell-press.svg" },
  { name: "Incline Barbell Press", primaryMuscle: "chest", secondaryMuscles: ["shoulders", "triceps"], equipment: "barbell", imageUrl: "/exercises/incline-barbell-press.svg" },
  { name: "Cable Chest Fly", primaryMuscle: "chest", secondaryMuscles: ["shoulders"], equipment: "cable", imageUrl: "/exercises/cable-chest-fly.svg" },
  { name: "Dumbbell Fly", primaryMuscle: "chest", secondaryMuscles: ["shoulders"], equipment: "dumbbell", imageUrl: "/exercises/dumbbell-fly.svg" },
  { name: "Dips (Chest Lean)", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "bodyweight", imageUrl: "/exercises/dips-chest-lean.svg" },
  { name: "Push-Ups", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders", "abs"], equipment: "bodyweight", imageUrl: "/exercises/push-ups.svg" },

  // Back
  { name: "Pull-Ups", primaryMuscle: "back", secondaryMuscles: ["biceps", "forearms"], equipment: "bodyweight", imageUrl: "/exercises/pull-ups.svg" },
  { name: "Lat Pulldown", primaryMuscle: "back", secondaryMuscles: ["biceps"], equipment: "cable", imageUrl: "/exercises/lat-pulldown.svg" },
  { name: "Barbell Bent-Over Row", primaryMuscle: "back", secondaryMuscles: ["biceps", "traps", "forearms"], equipment: "barbell", imageUrl: "/exercises/barbell-bent-over-row.svg" },
  { name: "Seated Cable Row", primaryMuscle: "back", secondaryMuscles: ["biceps", "traps"], equipment: "cable", imageUrl: "/exercises/seated-cable-row.svg" },
  { name: "Single-Arm Dumbbell Row", primaryMuscle: "back", secondaryMuscles: ["biceps", "forearms"], equipment: "dumbbell", imageUrl: "/exercises/single-arm-dumbbell-row.svg" },
  { name: "Chest-Supported Row", primaryMuscle: "back", secondaryMuscles: ["biceps", "traps"], equipment: "machine", imageUrl: "/exercises/chest-supported-row.svg" },

  // Shoulders & Traps
  { name: "Overhead Barbell Press", primaryMuscle: "shoulders", secondaryMuscles: ["triceps", "traps"], equipment: "barbell", imageUrl: "/exercises/overhead-barbell-press.svg" },
  { name: "Seated Dumbbell Shoulder Press", primaryMuscle: "shoulders", secondaryMuscles: ["triceps"], equipment: "dumbbell", imageUrl: "/exercises/seated-dumbbell-shoulder-press.svg" },
  { name: "Dumbbell Lateral Raise", primaryMuscle: "shoulders", secondaryMuscles: ["traps"], equipment: "dumbbell", imageUrl: "/exercises/dumbbell-lateral-raise.svg" },
  { name: "Cable Lateral Raise", primaryMuscle: "shoulders", secondaryMuscles: [], equipment: "cable", imageUrl: "/exercises/cable-lateral-raise.svg" },
  { name: "Face Pulls", primaryMuscle: "shoulders", secondaryMuscles: ["traps", "back"], equipment: "cable", imageUrl: "/exercises/face-pulls.svg" },
  { name: "Barbell Shrugs", primaryMuscle: "traps", secondaryMuscles: ["forearms"], equipment: "barbell", imageUrl: "/exercises/barbell-shrugs.svg" },

  // Arms (Biceps, Triceps, Forearms)
  { name: "Barbell Bicep Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "barbell", imageUrl: "/exercises/barbell-bicep-curl.svg" },
  { name: "Incline Dumbbell Curl", primaryMuscle: "biceps", secondaryMuscles: [], equipment: "dumbbell", imageUrl: "/exercises/incline-dumbbell-curl.svg" },
  { name: "Hammer Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "dumbbell", imageUrl: "/exercises/hammer-curl.svg" },
  { name: "Tricep Rope Pushdown", primaryMuscle: "triceps", secondaryMuscles: [], equipment: "cable", imageUrl: "/exercises/tricep-rope-pushdown.svg" },
  { name: "Overhead Cable Tricep Extension", primaryMuscle: "triceps", secondaryMuscles: [], equipment: "cable", imageUrl: "/exercises/overhead-cable-tricep-extension.svg" },
  { name: "EZ-Bar Skullcrushers", primaryMuscle: "triceps", secondaryMuscles: [], equipment: "barbell", imageUrl: "/exercises/ez-bar-skullcrushers.svg" },
  { name: "Wrist Curls", primaryMuscle: "forearms", secondaryMuscles: [], equipment: "dumbbell", imageUrl: "/exercises/wrist-curls.svg" },

  // Quads
  { name: "Barbell Back Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes", "hamstrings", "abs"], equipment: "barbell", imageUrl: "/exercises/barbell-back-squat.svg" },
  { name: "Front Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes", "abs"], equipment: "barbell", imageUrl: "/exercises/front-squat.svg" },
  { name: "Leg Press", primaryMuscle: "quads", secondaryMuscles: ["glutes"], equipment: "machine", imageUrl: "/exercises/leg-press.svg" },
  { name: "Bulgarian Split Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes", "hamstrings"], equipment: "dumbbell", imageUrl: "/exercises/bulgarian-split-squat.svg" },
  { name: "Leg Extension", primaryMuscle: "quads", secondaryMuscles: [], equipment: "machine", imageUrl: "/exercises/leg-extension.svg" },

  // Hamstrings & Glutes
  { name: "Conventional Deadlift", primaryMuscle: "hamstrings", secondaryMuscles: ["back", "glutes", "traps", "forearms"], equipment: "barbell", imageUrl: "/exercises/conventional-deadlift.svg" },
  { name: "Romanian Deadlift (RDL)", primaryMuscle: "hamstrings", secondaryMuscles: ["glutes", "back"], equipment: "barbell", imageUrl: "/exercises/romanian-deadlift.svg" },
  { name: "Seated Leg Curl", primaryMuscle: "hamstrings", secondaryMuscles: [], equipment: "machine", imageUrl: "/exercises/seated-leg-curl.svg" },
  { name: "Lying Leg Curl", primaryMuscle: "hamstrings", secondaryMuscles: [], equipment: "machine", imageUrl: "/exercises/lying-leg-curl.svg" },
  { name: "Barbell Hip Thrust", primaryMuscle: "glutes", secondaryMuscles: ["hamstrings"], equipment: "barbell", imageUrl: "/exercises/barbell-hip-thrust.svg" },

  // Calves & Abs
  { name: "Standing Calf Raise", primaryMuscle: "calves", secondaryMuscles: [], equipment: "machine", imageUrl: "/exercises/standing-calf-raise.svg" },
  { name: "Seated Calf Raise", primaryMuscle: "calves", secondaryMuscles: [], equipment: "machine", imageUrl: "/exercises/seated-calf-raise.svg" },
  { name: "Hanging Leg Raise", primaryMuscle: "abs", secondaryMuscles: ["forearms"], equipment: "bodyweight", imageUrl: "/exercises/hanging-leg-raise.svg" },
  { name: "Cable Crunch", primaryMuscle: "abs", secondaryMuscles: [], equipment: "cable", imageUrl: "/exercises/cable-crunch.svg" },
  { name: "Plank", primaryMuscle: "abs", secondaryMuscles: ["shoulders"], equipment: "bodyweight", imageUrl: "/exercises/plank.svg" },
];

async function main() {
  console.log("Seeding LIFTER database...");

  // 1. User Profile (idempotent)
  const existingProfile = await prisma.userProfile.findUnique({ where: { id: "default" } });
  const envPass = process.env.APP_PASSWORD || "lifter";
  const envToken =
    process.env.HEALTH_SYNC_TOKEN && !process.env.HEALTH_SYNC_TOKEN.startsWith("replace-with-")
      ? process.env.HEALTH_SYNC_TOKEN
      : crypto.randomBytes(24).toString("hex");

  if (!existingProfile) {
    await prisma.userProfile.create({
      data: {
        id: "default",
        displayName: "Athlete",
        calorieGoal: 2600,
        proteinGoal: 170,
        carbsGoal: 290,
        fatGoal: 80,
        waterGoalMl: 3000,
        stepGoal: 10000,
        themeMode: "dark",
        healthSyncToken: envToken,
        passwordHash: hashPassword(envPass),
      },
    });
  }

  if ((await prisma.goalHistory.count()) === 0) {
    await prisma.goalHistory.create({
      data: {
        effectiveDate: "1970-01-01",
        calorieGoal: existingProfile?.calorieGoal ?? 2600,
        proteinGoal: existingProfile?.proteinGoal ?? 170,
        carbsGoal: existingProfile?.carbsGoal ?? 290,
        fatGoal: existingProfile?.fatGoal ?? 80,
        waterGoalMl: existingProfile?.waterGoalMl ?? 3000,
        stepGoal: existingProfile?.stepGoal ?? 10000,
      },
    });
  }

  // 2. Nutrient Targets (NNR 2023 & EFSA ULs)
  const nnrUpdates = new Set(["cholesterol", "saturatedFat", "sugars", "omega3"]);
  for (const n of NUTRIENT_CATALOG) {
    await prisma.nutrientTarget.upsert({
      where: { key: n.key },
      update: nnrUpdates.has(n.key) ? { rdi: n.rdi, upperLimit: n.upperLimit } : {},
      create: {
        key: n.key,
        name: n.name,
        category: n.category,
        unit: n.unit,
        rdi: n.rdi,
        upperLimit: n.upperLimit,
        isCustom: n.category === "custom",
        sortOrder: n.sortOrder,
      },
    });
  }

  // 3. Staple Foods (includes realistic moisture/water g per 100g)
  const SEED_WATER_G: Record<string, number> = {
    "Chicken Breast (Raw)": 74,
    "Atlantic Salmon (Raw)": 69,
    "Whole Eggs": 76,
    "Rolled Oats": 8,
    "Whey Protein Isolate": 4,
    "Skyr (Plain, Low Fat)": 84,
    "Ground Beef (10% Fat, Raw)": 69,
    "Jasmine Rice (Dry)": 12,
    "Potatoes (Boiled, Skin On)": 77,
    "Broccoli (Raw)": 89,
    "Spinach (Raw)": 91,
    "Extra Virgin Olive Oil": 0,
    "Avocado": 73,
    "Almonds": 4,
    "Blueberries (Fresh/Frozen)": 84,
    "Banana": 75,
    "Rye Bread (Nordic Whole Grain)": 37,
    "Cottage Cheese (Low Fat 2%)": 82,
    "Greek Yogurt (Full Fat)": 81,
    "Peanut Butter (Natural)": 2,
    "Tuna (Canned in Water, Drained)": 74,
    "Semi-Skimmed Milk (1.5%)": 88,
    "Red Lentils (Dry)": 8,
    "Walnuts": 4,
    "Dark Chocolate (85%)": 1,
    "Sweet Potato (Baked)": 76,
    "Sardines (in Olive Oil, Drained)": 60,
    "Coffee (Brewed Black)": 99,
  };

  const FINNISH_NAMES: Record<string, string> = {
    "Chicken Breast (Raw)": "Broilerin rintafilee",
    "Atlantic Salmon (Raw)": "Lohi (raaka)",
    "Whole Eggs": "Kananmuna",
    "Rolled Oats": "Kaurahiutale",
    "Whey Protein Isolate": "Heraproteiini-isolaatti",
    "Skyr (Plain, Low Fat)": "Skyr (maustamaton)",
    "Ground Beef (10% Fat, Raw)": "Naudan jauheliha 10%",
    "Jasmine Rice (Dry)": "Jasmiiniriisi (kuiva)",
    "Potatoes (Boiled, Skin On)": "Peruna (keitetty)",
    "Broccoli (Raw)": "Parsakaali",
    "Spinach (Raw)": "Pinaatti",
    "Extra Virgin Olive Oil": "Oliiviöljy (ekstra-neitsyt)",
    "Avocado": "Avokado",
    "Almonds": "Manteli",
    "Blueberries (Fresh/Frozen)": "Mustikka",
    "Banana": "Banaani",
    "Rye Bread (Nordic Whole Grain)": "Ruisleipä",
    "Cottage Cheese (Low Fat 2%)": "Raejuusto 2%",
    "Greek Yogurt (Full Fat)": "Kreikkalainen jogurtti",
    "Peanut Butter (Natural)": "Maapähkinävoi",
    "Tuna (Canned in Water, Drained)": "Tonnikala vedessä",
    "Semi-Skimmed Milk (1.5%)": "Kevytmaito 1,5%",
    "Red Lentils (Dry)": "Punainen linssi (kuiva)",
    "Walnuts": "Saksanpähkinä",
    "Dark Chocolate (85%)": "Tumma suklaa 85%",
    "Sweet Potato (Baked)": "Bataatti",
    "Sardines (in Olive Oil, Drained)": "Sardiini öljyssä",
    "Coffee (Brewed Black)": "Kahvi (musta)",
    "Low-Fat Quark": "Maitorahka (rasvaton)",
    "Oat Drink (Fortified)": "Kaurajuoma",
    "Edam Cheese (17% Fat)": "Edam-juusto 17%",
    "Carrot (Raw)": "Porkkana",
    "Apple": "Omena",
    "Tomato": "Tomaatti",
    "Cucumber": "Kurkku",
  };

  for (const f of SEED_FOODS) {
    const fi = FINNISH_NAMES[f.name];
    const bilingualName = fi ? `${f.name} / ${fi}` : f.name;
    const nutrientsWithWater: NutrientMap = {
      ...f.nutrients,
      ...(f.nutrients.water === undefined && SEED_WATER_G[f.name] !== undefined
        ? { water: SEED_WATER_G[f.name] }
        : {}),
    };
    const existing = await prisma.foodItem.findFirst({
      where: {
        source: "seed",
        name: { in: [bilingualName, f.name] },
      },
    });
    if (!existing) {
      await prisma.foodItem.create({
        data: {
          name: bilingualName,
          brand: f.brand ?? null,
          source: "seed",
          servingSizeG: f.servingSizeG,
          servingLabel: f.servingLabel,
          nutrientsJson: JSON.stringify(nutrientsWithWater),
        },
      });
    } else {
      await prisma.foodItem.update({
        where: { id: existing.id },
        data: {
          name: bilingualName,
          nutrientsJson: JSON.stringify(nutrientsWithWater),
        },
      });
    }
  }

  for (const f of EXTRA_SEED_FOODS) {
    const bilingualName = f.fiName ? `${f.name} / ${f.fiName}` : f.name;
    const existing = await prisma.foodItem.findFirst({
      where: {
        source: "seed",
        name: { in: [bilingualName, f.name] },
      },
    });
    if (!existing) {
      await prisma.foodItem.create({
        data: {
          name: bilingualName,
          brand: f.brand ?? null,
          source: "seed",
          servingSizeG: f.servingSizeG,
          servingLabel: f.servingLabel,
          nutrientsJson: JSON.stringify(f.nutrients),
        },
      });
    } else {
      await prisma.foodItem.update({
        where: { id: existing.id },
        data: {
          name: bilingualName,
          servingSizeG: f.servingSizeG,
          servingLabel: f.servingLabel,
          nutrientsJson: JSON.stringify(f.nutrients),
        },
      });
    }
  }

  const totalSeededFoods = await prisma.foodItem.count({ where: { source: "seed" } });
  console.log(`Seeded foods total: ${totalSeededFoods}`);

  // 4. Exercise Library
  const exerciseMap = new Map<string, string>();
  for (const ex of SEED_EXERCISES) {
    const row = await prisma.exercise.upsert({
      where: { name: ex.name },
      update: { imageUrl: ex.imageUrl },
      create: {
        name: ex.name,
        primaryMuscle: ex.primaryMuscle,
        secondaryMusclesJson: JSON.stringify(ex.secondaryMuscles),
        equipment: ex.equipment,
        imageUrl: ex.imageUrl,
        isCustom: false,
      },
    });
    exerciseMap.set(ex.name, row.id);
  }

  // 5. Starter Workout Templates (idempotent)
  const templates = [
    {
      name: "Push Day A",
      description: "Chest, shoulders & triceps focus.",
      items: [
        { name: "Barbell Bench Press", sets: 4 },
        { name: "Incline Dumbbell Press", sets: 3 },
        { name: "Overhead Barbell Press", sets: 3 },
        { name: "Dumbbell Lateral Raise", sets: 3 },
        { name: "Tricep Rope Pushdown", sets: 3 },
      ],
    },
    {
      name: "Pull Day B",
      description: "Back, rear delts & biceps focus.",
      items: [
        { name: "Pull-Ups", sets: 4 },
        { name: "Barbell Bent-Over Row", sets: 3 },
        { name: "Seated Cable Row", sets: 3 },
        { name: "Face Pulls", sets: 3 },
        { name: "Barbell Bicep Curl", sets: 3 },
        { name: "Hammer Curl", sets: 2 },
      ],
    },
    {
      name: "Legs & Core",
      description: "Quads, hamstrings, glutes, calves & abs.",
      items: [
        { name: "Barbell Back Squat", sets: 4 },
        { name: "Romanian Deadlift (RDL)", sets: 3 },
        { name: "Leg Press", sets: 3 },
        { name: "Seated Leg Curl", sets: 3 },
        { name: "Standing Calf Raise", sets: 4 },
        { name: "Hanging Leg Raise", sets: 3 },
      ],
    },
  ];

  for (const tpl of templates) {
    const existing = await prisma.workoutTemplate.findFirst({ where: { name: tpl.name } });
    if (!existing) {
      await prisma.workoutTemplate.create({
        data: {
          name: tpl.name,
          description: tpl.description,
          exercises: {
            create: tpl.items
              .map((it, idx) => {
                const exId = exerciseMap.get(it.name);
                if (!exId) return null;
                return { exerciseId: exId, defaultSets: it.sets, sortOrder: idx };
              })
              .filter((x): x is { exerciseId: string; defaultSets: number; sortOrder: number } => x !== null),
          },
        },
      });
    }
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
