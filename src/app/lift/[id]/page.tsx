"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeftRight, Check, Plus, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { calculateEstimated1RM } from "@/lib/analytics";

interface Exercise {
  id: string;
  name: string;
  primaryMuscle: string;
  equipment: string;
  imageUrl: string;
}

interface WorkoutSet {
  id: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  isCompleted: boolean;
}

interface SessionExercise {
  id: string;
  exerciseId: string;
  originalExerciseId: string | null;
  exercise: Exercise;
  sets: WorkoutSet[];
}

interface WorkoutSession {
  id: string;
  name: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  exercises: SessionExercise[];
}

export default function LiveWorkoutPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [previousMap, setPreviousMap] = useState<
    Record<string, Array<{ setNumber: number; weightKg: number; reps: number }>>
  >({});
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [pickerMode, setPickerMode] = useState<
    { type: "add" } | { type: "swap"; sessionExerciseId: string; currentName: string } | null
  >(null);
  const [pickerQuery, setPickerQuery] = useState("");

  const load = useCallback(async () => {
    const [wRes, eRes] = await Promise.all([
      fetch(`/api/workouts/${params.id}`),
      fetch("/api/exercises"),
    ]);
    if (wRes.ok) {
      const json = await wRes.json();
      setSession(json.session);
      setPreviousMap(json.previousByExercise || {});
    }
    if (eRes.ok) {
      setAllExercises((await eRes.json()).exercises || []);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function patchWorkout(payload: Record<string, unknown>) {
    const res = await fetch(`/api/workouts/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const json = await res.json();
      setSession(json.session);
      setPreviousMap(json.previousByExercise || {});
    }
  }

  async function finishWorkout() {
    await patchWorkout({ action: "finish" });
    router.push("/lift");
  }

  if (!session) {
    return (
      <AppShell title="Workout" subtitle="Loading...">
        <div className="bento-card p-6 text-center text-xs" style={{ color: "var(--muted)" }}>
          Loading session...
        </div>
      </AppShell>
    );
  }

  const isCompleted = session.status === "completed";
  const filteredPicker = allExercises.filter((ex) =>
    ex.name.toLowerCase().includes(pickerQuery.toLowerCase())
  );

  return (
    <AppShell
      title={session.name}
      subtitle={isCompleted ? "Completed Workout" : "Live Session"}
      rightSlot={
        !isCompleted ? (
          <button
            onClick={finishWorkout}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            Finish
          </button>
        ) : undefined
      }
    >
      {session.exercises.map((se) => {
        const prevSets = previousMap[se.exerciseId] || [];
        const best1rm = se.sets.reduce((max, st) => {
          const v = calculateEstimated1RM(st.weightKg, st.reps);
          return v > max ? v : max;
        }, 0);

        return (
          <section key={se.id} className="bento-card p-3.5 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={se.exercise.imageUrl}
                alt={se.exercise.name}
                className="w-20 h-14 rounded-xl object-cover shrink-0 border"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold leading-snug">{se.exercise.name}</div>
                <div className="text-[11px] capitalize" style={{ color: "var(--muted)" }}>
                  {se.exercise.primaryMuscle} • Best Est. 1RM:{" "}
                  <span className="font-mono">{best1rm > 0 ? `${best1rm} kg` : "—"}</span>
                </div>
                {se.originalExerciseId && (
                  <div className="text-[10px]" style={{ color: "var(--status-low)" }}>
                    Swapped for this session only
                  </div>
                )}
              </div>
              {!isCompleted && (
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    onClick={() =>
                      setPickerMode({
                        type: "swap",
                        sessionExerciseId: se.id,
                        currentName: se.exercise.name,
                      })
                    }
                    className="p-1.5 rounded-lg surface-pill"
                    title="Swap exercise for this session"
                  >
                    <ArrowLeftRight size={13} />
                  </button>
                  <button
                    onClick={() =>
                      patchWorkout({ action: "remove_exercise", sessionExerciseId: se.id })
                    }
                    className="p-1.5 rounded-lg surface-pill"
                    title="Remove exercise"
                    style={{ color: "var(--muted)" }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>

            {/* Set Header */}
            <div
              className="grid grid-cols-12 gap-1.5 text-[10px] font-semibold px-1"
              style={{ color: "var(--muted)" }}
            >
              <span className="col-span-1">#</span>
              <span className="col-span-4">PREV</span>
              <span className="col-span-2 text-center">KG</span>
              <span className="col-span-2 text-center">REPS</span>
              <span className="col-span-3 text-right">DONE</span>
            </div>

            {/* Set Rows */}
            <div className="space-y-1.5">
              {se.sets.map((st, idx) => {
                const prev = prevSets[idx];
                return (
                  <div
                    key={st.id}
                    className="grid grid-cols-12 gap-1.5 items-center rounded-xl px-1.5 py-1.5 text-xs"
                    style={{
                      backgroundColor: st.isCompleted ? "var(--surface)" : "transparent",
                    }}
                  >
                    <span className="col-span-1 font-bold">{st.setNumber}</span>
                    <span
                      className="col-span-4 font-mono text-[11px] truncate"
                      style={{ color: "var(--muted)" }}
                    >
                      {prev ? `${prev.weightKg}×${prev.reps}` : "—"}
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      defaultValue={st.weightKg}
                      disabled={isCompleted}
                      onBlur={(e) =>
                        patchWorkout({
                          action: "update_set",
                          setId: st.id,
                          weightKg: Number(e.target.value) || 0,
                        })
                      }
                      className="col-span-2 rounded-lg py-1 text-center font-mono text-xs"
                    />
                    <input
                      type="number"
                      step="1"
                      defaultValue={st.reps}
                      disabled={isCompleted}
                      onBlur={(e) =>
                        patchWorkout({
                          action: "update_set",
                          setId: st.id,
                          reps: Number(e.target.value) || 0,
                        })
                      }
                      className="col-span-2 rounded-lg py-1 text-center font-mono text-xs"
                    />
                    <div className="col-span-3 flex items-center justify-end gap-1">
                      <button
                        disabled={isCompleted}
                        onClick={() =>
                          patchWorkout({
                            action: "update_set",
                            setId: st.id,
                            isCompleted: !st.isCompleted,
                          })
                        }
                        className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                        style={
                          st.isCompleted
                            ? { backgroundColor: "var(--status-ok)", color: "#0A0A0A" }
                            : { border: "1px solid var(--border)", color: "var(--muted)" }
                        }
                      >
                        <Check size={14} strokeWidth={3} />
                      </button>
                      {!isCompleted && (
                        <button
                          onClick={() =>
                            patchWorkout({ action: "delete_set", setId: st.id })
                          }
                          className="p-1"
                          style={{ color: "var(--muted)" }}
                          aria-label="Delete set"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {!isCompleted && (
              <button
                onClick={() =>
                  patchWorkout({ action: "add_set", sessionExerciseId: se.id })
                }
                className="w-full py-2 rounded-xl surface-pill text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus size={14} /> Add Set
              </button>
            )}
          </section>
        );
      })}

      {!isCompleted && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => setPickerMode({ type: "add" })}
            className="py-3 rounded-xl surface-pill text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus size={15} /> Add Exercise
          </button>
          <button
            onClick={finishWorkout}
            className="py-3 rounded-xl text-xs font-bold"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            Finish &amp; Save
          </button>
        </div>
      )}

      {/* Exercise Picker Modal (Add or Mid-Workout Swap) */}
      {pickerMode && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto bento-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">
                  {pickerMode.type === "swap" ? "Swap Exercise (This Session)" : "Add Exercise"}
                </h2>
                {pickerMode.type === "swap" && (
                  <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                    Replaces {pickerMode.currentName} without modifying your template.
                  </p>
                )}
              </div>
              <button onClick={() => setPickerMode(null)}>
                <X size={18} />
              </button>
            </div>

            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Search exercises..."
              className="w-full rounded-xl px-3 py-2 text-sm"
            />

            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {filteredPicker.map((ex) => (
                <button
                  key={ex.id}
                  onClick={async () => {
                    if (pickerMode.type === "swap") {
                      await patchWorkout({
                        action: "swap_exercise",
                        sessionExerciseId: pickerMode.sessionExerciseId,
                        newExerciseId: ex.id,
                      });
                    } else {
                      await patchWorkout({
                        action: "add_exercise",
                        exerciseId: ex.id,
                        defaultSets: 3,
                      });
                    }
                    setPickerMode(null);
                    setPickerQuery("");
                  }}
                  className="w-full text-left p-2.5 rounded-xl surface-pill flex items-center gap-3 text-xs"
                >
                  <img
                    src={ex.imageUrl}
                    alt={ex.name}
                    className="w-12 h-8 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{ex.name}</div>
                    <div className="text-[11px] capitalize" style={{ color: "var(--muted)" }}>
                      {ex.primaryMuscle} • {ex.equipment}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
