import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { todayIsoDate } from "@/lib/nutrients";

const schema = z.object({
  date: z.string().optional(),
  nutrientKey: z.string().min(1).max(60),
  label: z.string().min(1).max(80),
  amount: z.number().positive(),
  unit: z.string().min(1).max(20),
});

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") || todayIsoDate();
  const logs = await prisma.quickLogEntry.findMany({
    where: { date },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ logs });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const log = await prisma.quickLogEntry.create({
      data: {
        date: parsed.data.date || todayIsoDate(),
        nutrientKey: parsed.data.nutrientKey,
        label: parsed.data.label,
        amount: parsed.data.amount,
        unit: parsed.data.unit,
      },
    });
    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    console.error("QuickLogs POST error:", err);
    return NextResponse.json({ error: "Failed to save quick log." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  await prisma.quickLogEntry.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
