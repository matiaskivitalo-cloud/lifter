import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { calculateWeeklyMuscleVolume } from "@/lib/analytics";

const startSchema = z.object({
  templateId: z.string().optional().nullable(),
  name: z.string().min(1).max(80).optional(),
});

export async function GET() {
  const sessions = await prisma.workoutSession.findMany({
    orderBy: { startedAt: "desc" },
    take: 40,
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

  const enriched = sessions.map((s) => {
    let totalVolumeKg = 0;
    let completedSets = 0;
    for (const se of s.exercises) {
      for (const st of se.sets) {
        if (st.isCompleted) {
          completedSets += 1;
          totalVolumeKg += st.weightKg * st.reps;
        }
      }
    }
    return {
      ...s,
      completedSets,
      totalVolumeKg: Math.round(totalVolumeKg),
    };
  });

  const weeklyMuscleVolume = calculateWeeklyMuscleVolume(sessions);

  return NextResponse.json({ sessions: enriched, weeklyMuscleVolume });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = startSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.templateId) {
      const template = await prisma.workoutTemplate.findUnique({
        where: { id: parsed.data.templateId },
        include: { exercises: { orderBy: { sortOrder: "asc" } } },
      });
      if (!template) {
        return NextResponse.json({ error: "Template not found." }, { status: 404 });
      }

      // Prefer sets from the most recent completed session of the SAME workout template
      const lastSameSession = await prisma.workoutSession.findFirst({
        where: {
          templateId: template.id,
          status: "completed",
        },
        orderBy: { completedAt: "desc" },
        include: {
          exercises: {
            include: { sets: { orderBy: { setNumber: "asc" } } },
          },
        },
      });

      const prevMap = new Map<string, Array<{ weightKg: number; reps: number }>>();
      if (lastSameSession) {
        for (const se of lastSameSession.exercises) {
          const completed = se.sets.filter((s) => s.isCompleted);
          const sourceSets = completed.length > 0 ? completed : se.sets;
          if (sourceSets.length > 0) {
            prevMap.set(
              se.exerciseId,
              sourceSets.map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
            );
          }
        }
      }

      // Fallback: if an exercise wasn't in the last same session, look up any completed session in parallel
      const missingIds = template.exercises
        .map((te) => te.exerciseId)
        .filter((id) => !prevMap.has(id));
      const uniqueMissingIds = [...new Set(missingIds)];
      if (uniqueMissingIds.length > 0) {
        const fallbackResults = await Promise.all(
          uniqueMissingIds.map(async (exerciseId) => {
            const lastSe = await prisma.workoutSessionExercise.findFirst({
              where: {
                exerciseId,
                session: { status: "completed" },
              },
              orderBy: { session: { completedAt: "desc" } },
              include: { sets: { orderBy: { setNumber: "asc" } } },
            });
            return { exerciseId, lastSe };
          })
        );
        for (const { exerciseId, lastSe } of fallbackResults) {
          if (lastSe && lastSe.sets.length > 0) {
            const completed = lastSe.sets.filter((s) => s.isCompleted);
            const sourceSets = completed.length > 0 ? completed : lastSe.sets;
            prevMap.set(
              exerciseId,
              sourceSets.map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
            );
          }
        }
      }

      const session = await prisma.workoutSession.create({
        data: {
          templateId: template.id,
          name: parsed.data.name || template.name,
          status: "active",
          exercises: {
            create: template.exercises.map((te, idx) => {
              const prevSets = prevMap.get(te.exerciseId) || [];
              const fallbackSet = prevSets.length > 0 ? prevSets[prevSets.length - 1] : null;
              return {
                exerciseId: te.exerciseId,
                sortOrder: idx,
                sets: {
                  create: Array.from({ length: te.defaultSets }, (_, i) => ({
                    setNumber: i + 1,
                    weightKg: prevSets[i]?.weightKg ?? fallbackSet?.weightKg ?? 0,
                    reps: prevSets[i]?.reps ?? fallbackSet?.reps ?? 0,
                    isCompleted: false,
                  })),
                },
              };
            }),
          },
        },
        include: {
          exercises: {
            orderBy: { sortOrder: "asc" },
            include: { exercise: true, sets: { orderBy: { setNumber: "asc" } } },
          },
        },
      });
      return NextResponse.json({ session }, { status: 201 });
    }

    const session = await prisma.workoutSession.create({
      data: {
        name: parsed.data.name || "Custom Workout",
        status: "active",
      },
      include: { exercises: { include: { exercise: true, sets: true } } },
    });
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error("Workouts POST error:", err);
    return NextResponse.json({ error: "Failed to start workout." }, { status: 500 });
  }
}
