import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateRandomToken, hashPassword } from "@/lib/auth";
import { todayIsoDate } from "@/lib/nutrients";

const updateSchema = z.object({
  displayName: z.string().min(1).max(60).optional(),
  sex: z.enum(["male", "female", "other"]).optional(),
  age: z.number().int().min(10).max(120).optional(),
  heightCm: z.number().min(100).max(250).optional(),
  calorieGoal: z.number().min(800).max(10000).optional(),
  proteinGoal: z.number().min(20).max(600).optional(),
  carbsGoal: z.number().min(0).max(1500).optional(),
  fatGoal: z.number().min(10).max(400).optional(),
  waterGoalMl: z.number().min(500).max(10000).optional(),
  stepGoal: z.number().int().min(1000).max(50000).optional(),
  themeMode: z.enum(["dark", "light"]).optional(),
  regenerateHealthToken: z.boolean().optional(),
  newPassword: z.string().min(4).max(128).optional(),
});

export async function GET() {
  const profile = await prisma.userProfile.findUnique({
    where: { id: "default" },
    select: {
      id: true,
      displayName: true,
      sex: true,
      age: true,
      heightCm: true,
      calorieGoal: true,
      proteinGoal: true,
      carbsGoal: true,
      fatGoal: true,
      waterGoalMl: true,
      stepGoal: true,
      themeMode: true,
      healthSyncToken: true,
    },
  });

  if (!profile) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }

  return NextResponse.json({
    profile,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    geminiModel: process.env.GEMINI_MODEL || "gemini-helium",
  });
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { regenerateHealthToken, newPassword, ...fields } = parsed.data;
    const data: Record<string, unknown> = { ...fields };

    if (regenerateHealthToken) {
      data.healthSyncToken = generateRandomToken(24);
    }
    if (newPassword) {
      data.passwordHash = hashPassword(newPassword);
    }

    const prevProfile = await prisma.userProfile.findUnique({
      where: { id: "default" },
      select: {
        calorieGoal: true,
        proteinGoal: true,
        carbsGoal: true,
        fatGoal: true,
        waterGoalMl: true,
        stepGoal: true,
      },
    });

    const profile = await prisma.userProfile.update({
      where: { id: "default" },
      data,
      select: {
        id: true,
        displayName: true,
        sex: true,
        age: true,
        heightCm: true,
        calorieGoal: true,
        proteinGoal: true,
        carbsGoal: true,
        fatGoal: true,
        waterGoalMl: true,
        stepGoal: true,
        themeMode: true,
        healthSyncToken: true,
      },
    });

    const goalChanged =
      prevProfile &&
      ((fields.calorieGoal !== undefined && fields.calorieGoal !== prevProfile.calorieGoal) ||
        (fields.proteinGoal !== undefined && fields.proteinGoal !== prevProfile.proteinGoal) ||
        (fields.carbsGoal !== undefined && fields.carbsGoal !== prevProfile.carbsGoal) ||
        (fields.fatGoal !== undefined && fields.fatGoal !== prevProfile.fatGoal) ||
        (fields.waterGoalMl !== undefined && fields.waterGoalMl !== prevProfile.waterGoalMl) ||
        (fields.stepGoal !== undefined && fields.stepGoal !== prevProfile.stepGoal));

    if (goalChanged && prevProfile) {
      const today = todayIsoDate();
      const earlier = await prisma.goalHistory.findFirst({
        where: { effectiveDate: { lt: today } },
        select: { id: true },
      });
      if (!earlier) {
        await prisma.goalHistory.upsert({
          where: { effectiveDate: "1970-01-01" },
          update: {},
          create: {
            effectiveDate: "1970-01-01",
            calorieGoal: prevProfile.calorieGoal,
            proteinGoal: prevProfile.proteinGoal,
            carbsGoal: prevProfile.carbsGoal,
            fatGoal: prevProfile.fatGoal,
            waterGoalMl: prevProfile.waterGoalMl,
            stepGoal: prevProfile.stepGoal,
          },
        });
      }
      await prisma.goalHistory.upsert({
        where: { effectiveDate: today },
        update: {
          calorieGoal: profile.calorieGoal,
          proteinGoal: profile.proteinGoal,
          carbsGoal: profile.carbsGoal,
          fatGoal: profile.fatGoal,
          waterGoalMl: profile.waterGoalMl,
          stepGoal: profile.stepGoal,
        },
        create: {
          effectiveDate: today,
          calorieGoal: profile.calorieGoal,
          proteinGoal: profile.proteinGoal,
          carbsGoal: profile.carbsGoal,
          fatGoal: profile.fatGoal,
          waterGoalMl: profile.waterGoalMl,
          stepGoal: profile.stepGoal,
        },
      });
    }

    // Keep macro NutrientTarget RDIs in sync in a single transaction
    const rdiSyncOps = [];
    if (fields.calorieGoal !== undefined) {
      rdiSyncOps.push(
        prisma.nutrientTarget.updateMany({ where: { key: "calories" }, data: { rdi: fields.calorieGoal } })
      );
    }
    if (fields.proteinGoal !== undefined) {
      rdiSyncOps.push(
        prisma.nutrientTarget.updateMany({ where: { key: "protein" }, data: { rdi: fields.proteinGoal } })
      );
    }
    if (fields.carbsGoal !== undefined) {
      rdiSyncOps.push(
        prisma.nutrientTarget.updateMany({ where: { key: "carbs" }, data: { rdi: fields.carbsGoal } })
      );
    }
    if (fields.fatGoal !== undefined) {
      rdiSyncOps.push(
        prisma.nutrientTarget.updateMany({ where: { key: "fat" }, data: { rdi: fields.fatGoal } })
      );
    }
    if (fields.waterGoalMl !== undefined) {
      rdiSyncOps.push(
        prisma.nutrientTarget.updateMany({ where: { key: "water" }, data: { rdi: fields.waterGoalMl } })
      );
    }
    if (rdiSyncOps.length > 0) {
      await prisma.$transaction(rdiSyncOps);
    }

    return NextResponse.json({ profile });
  } catch (err) {
    console.error("Settings PUT error:", err);
    return NextResponse.json({ error: "Failed to update settings." }, { status: 500 });
  }
}
