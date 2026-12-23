import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { todayIsoDate } from "@/lib/nutrients";
import { calculateMovingAverage } from "@/lib/analytics";

const schema = z.object({
  date: z.string().optional(),
  weightKg: z.number().min(20).max(350),
  note: z.string().max(160).optional().nullable(),
});

export async function GET() {
  const logs = await prisma.bodyWeightLog.findMany({ orderBy: { date: "asc" } });
  const series = calculateMovingAverage(
    logs.map((l) => ({ date: l.date, value: l.weightKg })),
    7
  );
  return NextResponse.json({ logs: [...logs].reverse(), series });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const date = parsed.data.date || todayIsoDate();
    const log = await prisma.bodyWeightLog.upsert({
      where: { date },
      update: {
        weightKg: parsed.data.weightKg,
        note: parsed.data.note ?? null,
        source: "manual",
      },
      create: {
        date,
        weightKg: parsed.data.weightKg,
        note: parsed.data.note ?? null,
        source: "manual",
      },
    });
    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    console.error("Weight POST error:", err);
    return NextResponse.json({ error: "Failed to log weight." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  await prisma.bodyWeightLog.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
