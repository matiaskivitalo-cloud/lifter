import { prisma } from "@/lib/prisma";

export const DEFAULT_MEAL_NAMES = [
  "Breakfast",
  "Pre-Workout",
  "Post-Workout",
  "Lunch",
  "Dinner",
] as const;

const inflightByDate = new Map<string, Promise<void>>();

/**
 * Ensures a date has the 5 default meal groups if none exist yet.
 * Uses an in-flight Map guard per date so concurrent calls never duplicate rows.
 */
export async function ensureDefaultMealGroups(date: string): Promise<void> {
  const existingPromise = inflightByDate.get(date);
  if (existingPromise) {
    return existingPromise;
  }

  const work = (async () => {
    const count = await prisma.mealGroup.count({ where: { date } });
    if (count === 0) {
      await prisma.mealGroup.createMany({
        data: DEFAULT_MEAL_NAMES.map((name, idx) => ({
          date,
          name,
          sortOrder: idx,
        })),
      });
    }
  })().finally(() => {
    inflightByDate.delete(date);
  });

  inflightByDate.set(date, work);
  return work;
}
