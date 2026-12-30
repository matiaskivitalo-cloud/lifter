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
    isCompleted: z.boolean().optional(),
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
  z.object({
    action: z.literal("update_date"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
]);

async function findPreviousSets(
  exerciseId: string,
  excludeSessionId: string,
  templateId?: string | null
): Promise<Array<{ setNumber: number; weightKg: number; reps: number }>> {
  if (templateId) {
    const samePrev = await prisma.workoutSessionExercise.findFirst({
      where: {
        exerciseId,
        sessionId: { not: excludeSessionId },
        session: { status: "completed", templateId },
      },
      orderBy: { session: { completedAt: "desc" } },
      include: { sets: { where: { isCompleted: true }, orderBy: { setNumber: "asc" } } },
    });
    if (samePrev && samePrev.sets.length > 0) {
      return samePrev.sets.map((st) => ({
        setNumber: st.setNumber,
        weightKg: st.weightKg,
        reps: st.reps,
      }));
    }
  }

  const prev = await prisma.workoutSessionExercise.findFirst({
    where: {
      exerciseId,
      sessionId: { not: excludeSessionId },
      session: { status: "completed" },
    },
    orderBy: { session: { completedAt: "desc" } },
    include: { sets: { where: { isCompleted: true }, orderBy: { setNumber: "asc" } } },
  });
  return prev
    ? prev.sets.map((st) => ({
        setNumber: st.setNumber,
        weightKg: st.weightKg,
        reps: st.reps,
      }))
    : [];
}

async function loadSessionOnly(id: string) {
  return prisma.workoutSession.findUnique({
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
}

async function loadSessionWithPrevious(id: string) {
  const session = await loadSessionOnly(id);
  if (!session) return null;

  const uniqueExerciseIds = [...new Set(session.exercises.map((se) => se.exerciseId))];
  const entries = await Promise.all(
    uniqueExerciseIds.map(async (exerciseId) => [
      exerciseId,
      await findPreviousSets(exerciseId, session.id, session.templateId),
    ] as const)
  );
  const previousByExercise: Record<string, Array<{ setNumber: number; weightKg: number; reps: number }>> =
    Object.fromEntries(entries);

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
          isCompleted: p.isCompleted ?? false,
        },
      });
    } else if (p.action === "delete_set") {
      const targetSet = await prisma.workoutSet.findUnique({
        where: { id: p.setId },
        select: { id: true, sessionExerciseId: true },
      });
      if (targetSet) {
        await prisma.workoutSet.delete({ where: { id: targetSet.id } });
        const remaining = await prisma.workoutSet.findMany({
          where: { sessionExerciseId: targetSet.sessionExerciseId },
          orderBy: { setNumber: "asc" },
          select: { id: true },
        });
        await prisma.$transaction(
          remaining.map((st, idx) =>
            prisma.workoutSet.update({
              where: { id: st.id },
              data: { setNumber: idx + 1 },
            })
          )
        );
      }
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
        include: {
          session: { select: { templateId: true } },
          sets: { orderBy: { setNumber: "asc" } },
        },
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
      // Reset sets to the NEW exercise's previous weights/reps (or 0) so old weights never carry over
      const newPrevSets = await findPreviousSets(p.newExerciseId, id, se.session.templateId);
      const fallbackSet = newPrevSets.length > 0 ? newPrevSets[newPrevSets.length - 1] : null;
      await prisma.$transaction(
        se.sets.map((st, idx) =>
          prisma.workoutSet.update({
            where: { id: st.id },
            data: {
              weightKg: newPrevSets[idx]?.weightKg ?? fallbackSet?.weightKg ?? 0,
              reps: newPrevSets[idx]?.reps ?? fallbackSet?.reps ?? 0,
              isCompleted: false,
            },
          })
        )
      );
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
    } else if (p.action === "update_date") {
      await prisma.workoutSession.update({
        where: { id },
        data: {
          completedAt: new Date(`${p.date}T12:00:00.000Z`),
          startedAt: new Date(`${p.date}T11:00:00.000Z`),
        },
      });
    }

    const exercisesChanged =
      p.action === "add_exercise" ||
      p.action === "remove_exercise" ||
      p.action === "swap_exercise";

    if (exercisesChanged) {
      const updated = await loadSessionWithPrevious(id);
      return NextResponse.json(updated);
    }

    const session = await loadSessionOnly(id);
    return NextResponse.json({ session });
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
