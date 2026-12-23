import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const templateSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(80),
  description: z.string().max(240).optional().nullable(),
  exercises: z.array(
    z.object({
      exerciseId: z.string().min(1),
      defaultSets: z.number().int().min(1).max(20),
    })
  ),
});

export async function GET() {
  const templates = await prisma.workoutTemplate.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      exercises: {
        orderBy: { sortOrder: "asc" },
        include: { exercise: true },
      },
    },
  });
  return NextResponse.json({ templates });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = templateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const template = await prisma.workoutTemplate.create({
      data: {
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
        exercises: {
          create: parsed.data.exercises.map((e, i) => ({
            exerciseId: e.exerciseId,
            defaultSets: e.defaultSets,
            sortOrder: i,
          })),
        },
      },
      include: {
        exercises: { orderBy: { sortOrder: "asc" }, include: { exercise: true } },
      },
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (err) {
    console.error("Templates POST error:", err);
    return NextResponse.json({ error: "Failed to create template." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = templateSchema.safeParse(body);
    if (!parsed.success || !parsed.data.id) {
      return NextResponse.json({ error: "Valid template id and data required." }, { status: 400 });
    }
    const { id, name, description, exercises } = parsed.data;
    await prisma.workoutTemplateExercise.deleteMany({ where: { templateId: id } });
    const template = await prisma.workoutTemplate.update({
      where: { id },
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        exercises: {
          create: exercises.map((e, i) => ({
            exerciseId: e.exerciseId,
            defaultSets: e.defaultSets,
            sortOrder: i,
          })),
        },
      },
      include: {
        exercises: { orderBy: { sortOrder: "asc" }, include: { exercise: true } },
      },
    });
    return NextResponse.json({ template });
  } catch (err) {
    console.error("Templates PUT error:", err);
    return NextResponse.json({ error: "Failed to update template." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  await prisma.workoutTemplate.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
