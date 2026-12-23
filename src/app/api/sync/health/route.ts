import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { todayIsoDate } from "@/lib/nutrients";

const payloadSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  steps: z.coerce.number().int().min(0).max(200000).optional(),
  activeKcal: z.coerce.number().min(0).max(15000).optional(),
  basalKcal: z.coerce.number().min(0).max(10000).optional(),
  totalKcal: z.coerce.number().min(0).max(20000).optional(),
  sleepMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  restingHr: z.coerce.number().int().min(25).max(220).optional(),
  weightKg: z.coerce.number().min(20).max(350).optional(),
});

/**
 * Authenticated webhook for iPhone Shortcuts (Apple Health / Garmin Connect bridge).
 * Header: Authorization: Bearer <healthSyncToken>
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return NextResponse.json({ error: "Missing Bearer token." }, { status: 401 });
    }

    const profile = await prisma.userProfile.findUnique({
      where: { id: "default" },
      select: { healthSyncToken: true },
    });

    if (!profile || !profile.healthSyncToken || token !== profile.healthSyncToken) {
      return NextResponse.json({ error: "Invalid sync token." }, { status: 401 });
    }

    const body = await req.json();
    const parsed = payloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const date = d.date || todayIsoDate();
    const totalKcal =
      d.totalKcal !== undefined
        ? d.totalKcal
        : d.activeKcal !== undefined || d.basalKcal !== undefined
        ? (d.activeKcal ?? 0) + (d.basalKcal ?? 0)
        : undefined;

    const metric = await prisma.healthMetricLog.upsert({
      where: { date },
      update: {
        ...(d.steps !== undefined ? { steps: d.steps } : {}),
        ...(d.activeKcal !== undefined ? { activeKcal: d.activeKcal } : {}),
        ...(d.basalKcal !== undefined ? { basalKcal: d.basalKcal } : {}),
        ...(totalKcal !== undefined ? { totalKcal } : {}),
        ...(d.sleepMinutes !== undefined ? { sleepMinutes: d.sleepMinutes } : {}),
        ...(d.restingHr !== undefined ? { restingHr: d.restingHr } : {}),
        syncedAt: new Date(),
      },
      create: {
        date,
        steps: d.steps ?? null,
        activeKcal: d.activeKcal ?? null,
        basalKcal: d.basalKcal ?? null,
        totalKcal: totalKcal ?? null,
        sleepMinutes: d.sleepMinutes ?? null,
        restingHr: d.restingHr ?? null,
        source: "apple_health",
      },
    });

    if (d.weightKg !== undefined) {
      await prisma.bodyWeightLog.upsert({
        where: { date },
        update: { weightKg: d.weightKg, source: "apple_health" },
        create: { date, weightKg: d.weightKg, source: "apple_health" },
      });
    }

    return NextResponse.json({ ok: true, metric });
  } catch (err) {
    console.error("Health sync error:", err);
    return NextResponse.json({ error: "Failed to sync health data." }, { status: 500 });
  }
}
