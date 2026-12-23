import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createSchema = z.object({
  name: z.string().min(1).max(60),
  unit: z.string().min(1).max(20),
  rdi: z.number().min(0),
  upperLimit: z.number().positive().nullable().optional(),
});

const updateSchema = z.object({
  id: z.string().min(1),
  rdi: z.number().min(0).optional(),
  upperLimit: z.number().positive().nullable().optional(),
  name: z.string().min(1).max(60).optional(),
  unit: z.string().min(1).max(20).optional(),
});

export async function GET() {
  const nutrients = await prisma.nutrientTarget.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ nutrients });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const slug = parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const key = `custom_${slug}_${Date.now().toString(36)}`;
    const nutrient = await prisma.nutrientTarget.create({
      data: {
        key,
        name: parsed.data.name,
        category: "custom",
        unit: parsed.data.unit,
        rdi: parsed.data.rdi,
        upperLimit: parsed.data.upperLimit ?? null,
        isCustom: true,
        sortOrder: 90,
      },
    });
    return NextResponse.json({ nutrient }, { status: 201 });
  } catch (err) {
    console.error("Nutrients POST error:", err);
    return NextResponse.json({ error: "Failed to add custom nutrient." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { id, ...fields } = parsed.data;
    const nutrient = await prisma.nutrientTarget.update({
      where: { id },
      data: fields,
    });
    return NextResponse.json({ nutrient });
  } catch (err) {
    console.error("Nutrients PUT error:", err);
    return NextResponse.json({ error: "Failed to update nutrient target." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  const existing = await prisma.nutrientTarget.findUnique({ where: { id } });
  if (!existing || !existing.isCustom) {
    return NextResponse.json({ error: "Only custom nutrients can be deleted." }, { status: 400 });
  }
  await prisma.nutrientTarget.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
