import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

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

  return NextResponse.json({ sessions: enriched });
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

      // Look up most recent completed sets per exercise so we can pre-fill sensible defaults
      const prevMap = new Map<string, Array<{ weightKg: number; reps: number }>>();
      for (const te of template.exercises) {
        const lastSe = await prisma.workoutSessionExercise.findFirst({
          where: {
            exerciseId: te.exerciseId,
            session: { status: "completed" },
          },
          orderBy: { session: { completedAt: "desc" } },
          include: { sets: { orderBy: { setNumber: "asc" } } },
        });
        if (lastSe) {
          prevMap.set(
            te.exerciseId,
            lastSe.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
          );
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
              return {
                exerciseId: te.exerciseId,
                sortOrder: idx,
                sets: {
                  create: Array.from({ length: te.defaultSets }, (_, i) => ({
                    setNumber: i + 1,
                    weightKg: prevSets[i]?.weightKg ?? 0,
                    reps: prevSets[i]?.reps ?? 0,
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
