"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeftRight, Check, Plus, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { calculateEstimated1RM } from "@/lib/analytics";
import { formatDisplayDate, normalizeSearchText } from "@/lib/nutrients";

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
    | { type: "add" }
    | { type: "swap"; sessionExerciseId: string; currentName: string; currentExerciseId: string; currentMuscle: string }
    | null
  >(null);
  const [pickerQuery, setPickerQuery] = useState("");
  const [editingHistory, setEditingHistory] = useState(false);
  const [historyName, setHistoryName] = useState("");
  const [historyDate, setHistoryDate] = useState("");

  const load = useCallback(async () => {
    const [wRes, eRes] = await Promise.all([
      fetch(`/api/workouts/${params.id}`),
      fetch("/api/exercises"),
    ]);
    if (wRes.ok) {
      const json = await wRes.json();
      setSession(json.session);
      setPreviousMap(json.previousByExercise || {});
      if (json.session) {
        setHistoryName(json.session.name || "");
        setHistoryDate((json.session.completedAt || json.session.startedAt || "").slice(0, 10));
      }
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
      if (json.previousByExercise !== undefined) {
        setPreviousMap(json.previousByExercise || {});
      }
      if (json.session) {
        setHistoryName(json.session.name || "");
        setHistoryDate((json.session.completedAt || json.session.startedAt || "").slice(0, 10));
      }
    }
  }

  async function finishWorkout() {
    if (!session) return;
    const totalSets = session.exercises.reduce((s, e) => s + e.sets.length, 0);
    const doneSets = session.exercises.reduce(
      (s, e) => s + e.sets.filter((st) => st.isCompleted).length,
      0
    );
    if (totalSets > 0 && doneSets < totalSets) {
      const proceed = window.confirm(
        `Finish workout with ${doneSets}/${totalSets} sets checked off?`
      );
      if (!proceed) return;
    }
    await patchWorkout({ action: "finish" });
    router.push("/lift");
  }

  async function discardWorkout() {
    const completed = session?.status === "completed";
    if (
      !window.confirm(
        completed
          ? "Delete this workout from history? Logged sets in this session will be deleted."
          : "Discard this workout? Logged sets in this session will be deleted."
      )
    ) {
      return;
    }
    await fetch(`/api/workouts/${params.id}`, { method: "DELETE" });
    router.push(completed ? "/lift?tab=history" : "/lift");
  }

  if (!session) {
    return (
      <AppShell title="Workout" subtitle="Loading..." backHref="/lift" backLabel="Back to Lift">
        <div className="bento-card p-6 text-center text-xs" style={{ color: "var(--muted)" }}>
          Loading session...
        </div>
      </AppShell>
    );
  }

  const isCompleted = session.status === "completed";
  const canEdit = !isCompleted || editingHistory;

  // Smart swap sorting: same muscle group first, exclude currently selected exercise
  const pickerQNorm = normalizeSearchText(pickerQuery);
  const filteredPicker = allExercises
    .filter((ex) => {
      if (pickerMode?.type === "swap" && ex.id === pickerMode.currentExerciseId) {
        return false;
      }
      if (!pickerQNorm) return true;
      return normalizeSearchText(`${ex.name} ${ex.primaryMuscle} ${ex.equipment}`).includes(pickerQNorm);
    })
    .sort((a, b) => {
      if (pickerMode?.type === "swap") {
        const aSame = a.primaryMuscle === pickerMode.currentMuscle ? 0 : 1;
        const bSame = b.primaryMuscle === pickerMode.currentMuscle ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
      }
      return a.name.localeCompare(b.name);
    });

  return (
    <AppShell
      title={session.name}
      subtitle={
        isCompleted
          ? `Completed • ${formatDisplayDate(session.completedAt || session.startedAt)}`
          : "Live Session"
      }
      backHref={isCompleted ? "/lift?tab=history" : "/lift"}
      backLabel={isCompleted ? "Back to workout history" : "Back to Lift"}
      rightSlot={
        !isCompleted ? (
          <button
            onClick={finishWorkout}
            className="px-4 min-h-[38px] rounded-full text-xs font-bold"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            Finish
          </button>
        ) : (
          <button
            onClick={() => setEditingHistory((v) => !v)}
            className="px-4 min-h-[38px] rounded-full text-xs font-bold"
            style={
              editingHistory
                ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                : { backgroundColor: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)" }
            }
          >
            {editingHistory ? "Done" : "Edit"}
          </button>
        )
      }
    >
      {isCompleted && editingHistory && (
        <section className="bento-card p-3.5 space-y-2.5 text-xs">
          <div className="font-bold">Edit Workout Details</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span style={{ color: "var(--muted)" }}>Workout Name</span>
              <input
                type="text"
                value={historyName}
                onChange={(e) => setHistoryName(e.target.value)}
                onBlur={() => {
                  const trimmed = historyName.trim();
                  if (trimmed && trimmed !== session.name) {
                    patchWorkout({ action: "rename", name: trimmed });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className="w-full min-h-[40px] rounded-xl px-3 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span style={{ color: "var(--muted)" }}>Completed Date</span>
              <input
                type="date"
                value={historyDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setHistoryDate(next);
                  if (/^\d{4}-\d{2}-\d{2}$/.test(next)) {
                    patchWorkout({ action: "update_date", date: next });
                  }
                }}
                className="w-full min-h-[40px] rounded-xl px-3 text-sm tabular-nums"
              />
            </label>
          </div>
        </section>
      )}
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
                className={`w-20 h-14 rounded-xl object-cover shrink-0 border${se.exercise.imageUrl.startsWith("/exercises/") ? " exercise-svg" : ""}`}
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold leading-snug">{se.exercise.name}</div>
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                  <span className="capitalize">{se.exercise.primaryMuscle}</span> • Best Est. 1RM:{" "}
                  <span className="tabular-nums">{best1rm > 0 ? `${best1rm} kg` : "—"}</span>
                </div>
                {se.originalExerciseId && (
                  <div className="text-[10px]" style={{ color: "var(--status-low)" }}>
                    Swapped for this session only
                  </div>
                )}
              </div>
            </div>

            {canEdit && (
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    setPickerMode({
                      type: "swap",
                      sessionExerciseId: se.id,
                      currentName: se.exercise.name,
                      currentExerciseId: se.exerciseId,
                      currentMuscle: se.exercise.primaryMuscle,
                    })
                  }
                  className="px-3 min-h-[36px] rounded-xl surface-pill text-xs font-semibold flex items-center gap-1.5"
                >
                  <ArrowLeftRight size={13} /> Swap
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(`Remove ${se.exercise.name} from this session?`)) {
                      patchWorkout({ action: "remove_exercise", sessionExerciseId: se.id });
                    }
                  }}
                  className="px-3 min-h-[36px] rounded-xl surface-pill text-xs font-semibold flex items-center gap-1.5"
                  style={{ color: "var(--muted)" }}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            )}

            {/* Set Header */}
            <div
              className="grid grid-cols-12 gap-1.5 text-[10px] font-semibold px-1"
              style={{ color: "var(--muted)" }}
            >
              <span className="col-span-1 text-center">#</span>
              <span className="col-span-3">PREV</span>
              <span className="col-span-3 text-center">KG</span>
              <span className="col-span-2 text-center">REPS</span>
              <span className="col-span-3 text-center">DONE</span>
            </div>

            {/* Set Rows (42px+ mobile touch targets, no literal "0" defaults) */}
            <div className="space-y-1.5">
              {se.sets.map((st, idx) => {
                const prev = prevSets[idx];
                return (
                  <div
                    key={st.id}
                    className="grid grid-cols-12 gap-1.5 items-center rounded-xl px-1 py-1 text-xs"
                    style={{
                      backgroundColor: st.isCompleted ? "var(--surface)" : "transparent",
                    }}
                  >
                    <div className="col-span-1 flex flex-col items-center justify-center">
                      <span className="font-bold">{st.setNumber}</span>
                    </div>
                    <span
                      className="col-span-3 tabular-nums text-[11px] truncate"
                      style={{ color: "var(--muted)" }}
                    >
                      {prev ? `${prev.weightKg}×${prev.reps}` : "—"}
                    </span>
                    <input
                      key={`kg-${st.id}-${se.exerciseId}-${st.weightKg}`}
                      type="number"
                      step="0.5"
                      defaultValue={st.weightKg > 0 ? st.weightKg : ""}
                      placeholder="0"
                      disabled={!canEdit}
                      aria-label={`Set ${st.setNumber} weight kg`}
                      onBlur={(e) =>
                        patchWorkout({
                          action: "update_set",
                          setId: st.id,
                          weightKg: Number(e.target.value) || 0,
                        })
                      }
                      className="col-span-3 min-h-[42px] rounded-xl text-center tabular-nums text-sm"
                    />
                    <input
                      key={`reps-${st.id}-${se.exerciseId}-${st.reps}`}
                      type="number"
                      step="1"
                      defaultValue={st.reps > 0 ? st.reps : ""}
                      placeholder="0"
                      disabled={!canEdit}
                      aria-label={`Set ${st.setNumber} reps`}
                      onBlur={(e) =>
                        patchWorkout({
                          action: "update_set",
                          setId: st.id,
                          reps: Number(e.target.value) || 0,
                        })
                      }
                      className="col-span-2 min-h-[42px] rounded-xl text-center tabular-nums text-sm"
                    />
                    <div className="col-span-3 flex items-center justify-center gap-1.5">
                      <button
                        disabled={!canEdit}
                        aria-label={`Mark set ${st.setNumber} done`}
                        onClick={async () => {
                          await patchWorkout({
                            action: "update_set",
                            setId: st.id,
                            isCompleted: !st.isCompleted,
                          });
                        }}
                        className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0"
                        style={
                          st.isCompleted
                            ? { backgroundColor: "var(--status-ok)", color: "#0A0A0A" }
                            : { border: "1px solid var(--border)", color: "var(--muted)" }
                        }
                      >
                        <Check size={16} strokeWidth={3} />
                      </button>
                      {canEdit && se.sets.length > 1 && (
                        <button
                          onClick={() => patchWorkout({ action: "delete_set", setId: st.id })}
                          className="w-7 h-10 flex items-center justify-center rounded-lg"
                          style={{ color: "var(--muted)" }}
                          aria-label={`Delete set ${st.setNumber}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {canEdit && (
              <button
                onClick={() => {
                  const last = se.sets[se.sets.length - 1];
                  patchWorkout({
                    action: "add_set",
                    sessionExerciseId: se.id,
                    weightKg: last?.weightKg ?? 0,
                    reps: last?.reps ?? 0,
                    isCompleted,
                  });
                }}
                className="w-full min-h-[42px] rounded-xl surface-pill text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus size={14} /> Add Set
              </button>
            )}
          </section>
        );
      })}

      {canEdit && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => setPickerMode({ type: "add" })}
              className="min-h-[44px] rounded-xl surface-pill text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus size={15} /> Add Exercise
            </button>
            {isCompleted ? (
              <button
                onClick={() => setEditingHistory(false)}
                className="min-h-[44px] rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                Done Editing
              </button>
            ) : (
              <button
                onClick={finishWorkout}
                className="min-h-[44px] rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                Finish
              </button>
            )}
          </div>
          <button
            onClick={discardWorkout}
            className="w-full min-h-[40px] rounded-xl text-xs font-semibold"
            style={{ color: "var(--status-ul)" }}
          >
            {isCompleted ? "Delete Workout from History" : "Discard Workout"}
          </button>
        </div>
      )}

      {/* Exercise Picker Modal (Add or Smart Mid-Workout Swap) */}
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
                    Same muscle group shown first. Template stays unchanged.
                  </p>
                )}
              </div>
              <button
                onClick={() => setPickerMode(null)}
                aria-label="Close exercise picker"
                className="w-9 h-9 rounded-full surface-pill flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Search exercises..."
              className="w-full min-h-[42px] rounded-xl px-3 text-sm"
            />

            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {filteredPicker.map((ex) => {
                const isSameMuscle =
                  pickerMode.type === "swap" && ex.primaryMuscle === pickerMode.currentMuscle;
                return (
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
                      className={`w-12 h-8 rounded-lg object-cover shrink-0${ex.imageUrl.startsWith("/exercises/") ? " exercise-svg" : ""}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{ex.name}</div>
                      <div className="text-[11px] capitalize" style={{ color: "var(--muted)" }}>
                        {ex.primaryMuscle} • {ex.equipment}
                      </div>
                    </div>
                    {isSameMuscle && (
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: "var(--card)",
                          color: "var(--status-ok)",
                        }}
                      >
                        Match
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
