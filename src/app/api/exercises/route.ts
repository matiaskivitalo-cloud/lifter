import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createSchema = z.object({
  name: z.string().min(1).max(100),
  primaryMuscle: z.string().min(1).max(40),
  secondaryMuscles: z.array(z.string()).default([]),
  equipment: z.string().default("barbell"),
  imageUrl: z.string().optional(),
  instructions: z.string().max(600).optional(),
});

export async function GET(req: NextRequest) {
  const muscle = (req.nextUrl.searchParams.get("muscle") || "").toLowerCase();
  const q = (req.nextUrl.searchParams.get("q") || "").trim();

  const rows = await prisma.exercise.findMany({
    where: {
      ...(muscle ? { primaryMuscle: muscle } : {}),
      ...(q ? { name: { contains: q } } : {}),
    },
    orderBy: [{ isCustom: "desc" }, { primaryMuscle: "asc" }, { name: "asc" }],
  });

  const exercises = rows.map((ex) => {
    let secondaryMuscles: string[] = [];
    try {
      secondaryMuscles = JSON.parse(ex.secondaryMusclesJson);
    } catch {
      secondaryMuscles = [];
    }
    return { ...ex, secondaryMuscles };
  });

  return NextResponse.json({ exercises });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const primary = parsed.data.primaryMuscle.toLowerCase();
    const fallbackImg = ["chest", "back", "shoulders", "quads", "hamstrings", "calves", "abs"].includes(primary)
      ? `/exercises/${primary}.svg`
      : "/exercises/arms.svg";

    const ex = await prisma.exercise.create({
      data: {
        name: parsed.data.name.trim(),
        primaryMuscle: primary,
        secondaryMusclesJson: JSON.stringify(parsed.data.secondaryMuscles.map((m) => m.toLowerCase())),
        equipment: parsed.data.equipment,
        imageUrl: parsed.data.imageUrl?.trim() || fallbackImg,
        instructions: parsed.data.instructions?.trim() || null,
        isCustom: true,
      },
    });
    return NextResponse.json({ exercise: ex }, { status: 201 });
  } catch (err) {
    console.error("Exercises POST error:", err);
    return NextResponse.json({ error: "Failed to create exercise (name may already exist)." }, { status: 400 });
  }
}
