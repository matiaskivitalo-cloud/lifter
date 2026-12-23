import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_set"),
    setId: z.string().min(1),
    weightKg: z.number().min(0).max(1000).optional(),
    reps: z.number().int().min(0).max(500).optional(),
    isCompleted: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("add_set"),
    sessionExerciseId: z.string().min(1),
    weightKg: z.number().min(0).max(1000).optional(),
    reps: z.number().int().min(0).max(500).optional(),
  }),
  z.object({
    action: z.literal("delete_set"),
    setId: z.string().min(1),
  }),
  z.object({
    action: z.literal("add_exercise"),
    exerciseId: z.string().min(1),
    defaultSets: z.number().int().min(1).max(20).optional(),
  }),
  z.object({
    action: z.literal("remove_exercise"),
    sessionExerciseId: z.string().min(1),
  }),
  z.object({
    action: z.literal("swap_exercise"),
    sessionExerciseId: z.string().min(1),
    newExerciseId: z.string().min(1),
  }),
  z.object({
    action: z.literal("finish"),
    notes: z.string().max(600).optional(),
  }),
  z.object({
    action: z.literal("rename"),
    name: z.string().min(1).max(80),
  }),
]);

async function loadSessionWithPrevious(id: string) {
  const session = await prisma.workoutSession.findUnique({
    where: { id },
    include: {
      exercises: {
        orderBy: { sortOrder: "asc" },
        include: {
          exercise: true,
          sets: { orderBy: { setNumber: "asc" } },
        },
      },
    },
  });
  if (!session) return null;

  const previousByExercise: Record<string, Array<{ setNumber: number; weightKg: number; reps: number }>> = {};
  for (const se of session.exercises) {
    const prev = await prisma.workoutSessionExercise.findFirst({
      where: {
        exerciseId: se.exerciseId,
        sessionId: { not: session.id },
        session: { status: "completed" },
      },
      orderBy: { session: { completedAt: "desc" } },
      include: { sets: { where: { isCompleted: true }, orderBy: { setNumber: "asc" } } },
    });
    previousByExercise[se.exerciseId] = prev
      ? prev.sets.map((st) => ({
          setNumber: st.setNumber,
          weightKg: st.weightKg,
          reps: st.reps,
        }))
      : [];
  }

  return { session, previousByExercise };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const data = await loadSessionWithPrevious(id);
  if (!data) {
    return NextResponse.json({ error: "Workout session not found." }, { status: 404 });
  }
  return NextResponse.json(data);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const p = parsed.data;
    if (p.action === "update_set") {
      await prisma.workoutSet.update({
        where: { id: p.setId },
        data: {
          ...(p.weightKg !== undefined ? { weightKg: p.weightKg } : {}),
          ...(p.reps !== undefined ? { reps: p.reps } : {}),
          ...(p.isCompleted !== undefined ? { isCompleted: p.isCompleted } : {}),
        },
      });
    } else if (p.action === "add_set") {
      const existing = await prisma.workoutSet.findMany({
        where: { sessionExerciseId: p.sessionExerciseId },
        orderBy: { setNumber: "desc" },
        take: 1,
      });
      const last = existing[0];
      await prisma.workoutSet.create({
        data: {
          sessionExerciseId: p.sessionExerciseId,
          setNumber: (last?.setNumber ?? 0) + 1,
          weightKg: p.weightKg ?? last?.weightKg ?? 0,
          reps: p.reps ?? last?.reps ?? 0,
          isCompleted: false,
        },
      });
    } else if (p.action === "delete_set") {
      await prisma.workoutSet.delete({ where: { id: p.setId } });
    } else if (p.action === "add_exercise") {
      const count = await prisma.workoutSessionExercise.count({ where: { sessionId: id } });
      await prisma.workoutSessionExercise.create({
        data: {
          sessionId: id,
          exerciseId: p.exerciseId,
          sortOrder: count,
          sets: {
            create: Array.from({ length: p.defaultSets ?? 3 }, (_, i) => ({
              setNumber: i + 1,
              weightKg: 0,
              reps: 0,
              isCompleted: false,
            })),
          },
        },
      });
    } else if (p.action === "remove_exercise") {
      await prisma.workoutSessionExercise.delete({ where: { id: p.sessionExerciseId } });
    } else if (p.action === "swap_exercise") {
      // Mid-workout swap: updates ONLY this session row, never alters the WorkoutTemplate!
      const se = await prisma.workoutSessionExercise.findUnique({
        where: { id: p.sessionExerciseId },
      });
      if (!se) {
        return NextResponse.json({ error: "Session exercise not found." }, { status: 404 });
      }
      await prisma.workoutSessionExercise.update({
        where: { id: p.sessionExerciseId },
        data: {
          exerciseId: p.newExerciseId,
          originalExerciseId: se.originalExerciseId ?? se.exerciseId,
        },
      });
    } else if (p.action === "finish") {
      await prisma.workoutSession.update({
        where: { id },
        data: {
          status: "completed",
          completedAt: new Date(),
          ...(p.notes !== undefined ? { notes: p.notes } : {}),
        },
      });
    } else if (p.action === "rename") {
      await prisma.workoutSession.update({
        where: { id },
        data: { name: p.name.trim() },
      });
    }

    const updated = await loadSessionWithPrevious(id);
    return NextResponse.json(updated);
  } catch (err) {
    console.error("Workout PATCH error:", err);
    return NextResponse.json({ error: "Failed to update workout." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await prisma.workoutSession.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
