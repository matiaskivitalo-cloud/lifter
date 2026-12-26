"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera, Dumbbell, History, Plus, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModernSelect } from "@/components/ModernSelect";
import { MuscleHeatmap } from "@/components/MuscleHeatmap";
import { ALL_MUSCLES } from "@/lib/analytics";
import { formatDisplayDate, normalizeSearchText } from "@/lib/nutrients";

interface Exercise {
  id: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles?: string[];
  equipment: string;
  imageUrl: string;
  isCustom: boolean;
}

interface Template {
  id: string;
  name: string;
  description: string | null;
  exercises: Array<{ id: string; defaultSets: number; exercise: Exercise }>;
}

interface SessionSummary {
  id: string;
  name: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  completedSets: number;
  totalVolumeKg: number;
  exercises: Array<{ id: string; exercise: Exercise; sets: Array<{ isCompleted: boolean }> }>;
}

function LiftPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab: "train" | "volume" | "history" | "exercises" =
    tabParam === "history" || tabParam === "volume" || tabParam === "exercises"
      ? tabParam
      : "train";
  const [tab, setTab] = useState<"train" | "volume" | "history" | "exercises">(initialTab);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [weeklyVolume, setWeeklyVolume] = useState<Record<string, number>>({});
  const [muscleFilter, setMuscleFilter] = useState("");
  const [searchQ, setSearchQ] = useState("");

  // New Template modal
  const [showNewTpl, setShowNewTpl] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplSearch, setTplSearch] = useState("");
  const [tplPicked, setTplPicked] = useState<Array<{ exerciseId: string; name: string; defaultSets: number }>>([]);

  // New Custom Exercise modal
  const [showNewEx, setShowNewEx] = useState(false);
  const [exName, setExName] = useState("");
  const [exMuscle, setExMuscle] = useState("chest");
  const [exEquip, setExEquip] = useState("dumbbell");
  const [exPhotoUrl, setExPhotoUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const [tRes, sRes, eRes, dRes] = await Promise.all([
      fetch("/api/templates"),
      fetch("/api/workouts"),
      fetch("/api/exercises"),
      fetch("/api/dashboard"),
    ]);
    if (tRes.ok) setTemplates((await tRes.json()).templates || []);
    if (sRes.ok) setSessions((await sRes.json()).sessions || []);
    if (eRes.ok) setExercises((await eRes.json()).exercises || []);
    if (dRes.ok) setWeeklyVolume((await dRes.json()).weeklyMuscleVolume || {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeSession = sessions.find((s) => s.status === "active");
  const completedSessions = sessions.filter((s) => s.status === "completed");

  async function startSession(templateId?: string, name?: string) {
    const res = await fetch("/api/workouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId: templateId || null, name }),
    });
    const json = await res.json();
    if (json?.session?.id) {
      router.push(`/lift/${json.session.id}`);
    }
  }

  async function deleteTemplate(id: string) {
    if (!window.confirm("Delete this workout template?")) return;
    await fetch(`/api/templates?id=${id}`, { method: "DELETE" });
    load();
  }

  async function createTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!tplName.trim() || tplPicked.length === 0) return;
    await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tplName.trim(),
        description: tplDesc.trim() || null,
        exercises: tplPicked.map((p) => ({
          exerciseId: p.exerciseId,
          defaultSets: p.defaultSets,
        })),
      }),
    });
    setTplName("");
    setTplDesc("");
    setTplPicked([]);
    setShowNewTpl(false);
    load();
  }

  async function handleExercisePhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const json = await res.json();
      if (json.url) setExPhotoUrl(json.url);
    } finally {
      setUploading(false);
    }
  }

  async function createExercise(e: React.FormEvent) {
    e.preventDefault();
    if (!exName.trim()) return;
    await fetch("/api/exercises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: exName.trim(),
        primaryMuscle: exMuscle,
        equipment: exEquip,
        imageUrl: exPhotoUrl || undefined,
      }),
    });
    setExName("");
    setExPhotoUrl("");
    setShowNewEx(false);
    load();
  }

  const qNorm = normalizeSearchText(searchQ);
  const filteredExercises = exercises.filter((ex) => {
    if (muscleFilter && ex.primaryMuscle !== muscleFilter) return false;
    if (qNorm && !normalizeSearchText(`${ex.name} ${ex.primaryMuscle} ${ex.equipment}`).includes(qNorm)) {
      return false;
    }
    return true;
  });

  const tplQNorm = normalizeSearchText(tplSearch);
  const filteredTplExercises = exercises.filter((ex) => {
    if (!tplQNorm) return true;
    return normalizeSearchText(`${ex.name} ${ex.primaryMuscle} ${ex.equipment}`).includes(tplQNorm);
  });

  return (
    <AppShell title="Lift" subtitle="Workouts & Muscle Volume">
      {/* Sub-tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl surface-pill text-[11px] font-semibold">
        {(
          [
            ["train", "Train"],
            ["volume", "Volume"],
            ["history", "History"],
            ["exercises", "Library"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="py-2 rounded-xl transition-colors"
            style={
              tab === id
                ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                : { color: "var(--muted)" }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* TRAIN TAB */}
      {tab === "train" && (
        <div className="space-y-3.5">
          {activeSession && (
            <Link
              href={`/lift/${activeSession.id}`}
              className="bento-card p-4 flex items-center justify-between border"
              style={{ borderColor: "var(--status-ok)" }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--status-ok)" }}>
                  Active Session
                </div>
                <div className="text-base font-bold">{activeSession.name}</div>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  {activeSession.completedSets} sets completed
                </div>
              </div>
              <span
                className="px-4 py-2 rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                Resume
              </span>
            </Link>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Workout Templates</h2>
            <div className="flex gap-2">
              <button
                onClick={() => setShowNewTpl(true)}
                className="px-3 py-1.5 rounded-xl surface-pill text-xs font-semibold flex items-center gap-1"
              >
                <Plus size={13} /> Template
              </button>
              <button
                onClick={() => startSession(undefined, "Quick Workout")}
                className="px-3.5 min-h-[38px] rounded-xl text-xs font-bold"
                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
              >
                + Quick
              </button>
            </div>
          </div>

          {templates.map((tpl) => (
            <section key={tpl.id} className="bento-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold">{tpl.name}</h3>
                  {tpl.description && (
                    <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                      {tpl.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => deleteTemplate(tpl.id)}
                    aria-label="Delete template"
                    className="p-2 rounded-xl surface-pill"
                    style={{ color: "var(--muted)" }}
                  >
                    <Trash2 size={13} />
                  </button>
                  <button
                    onClick={() => startSession(tpl.id)}
                    className="px-4 py-2 rounded-xl text-xs font-bold"
                    style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                  >
                    Start
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tpl.exercises.map((te) => (
                  <span
                    key={te.id}
                    className="surface-pill px-2.5 py-1 rounded-lg text-[11px]"
                    style={{ color: "var(--muted)" }}
                  >
                    {te.defaultSets}× {te.exercise.name}
                  </span>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* WEEKLY MUSCLE VOLUME TAB */}
      {tab === "volume" && (
        <section className="bento-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Weekly Muscle Volume</h2>
            <Dumbbell size={16} style={{ color: "var(--muted)" }} />
          </div>
          <MuscleHeatmap volume={weeklyVolume} />
        </section>
      )}

      {/* HISTORY TAB */}
      {tab === "history" && (
        <div className="space-y-2.5">
          {completedSessions.length === 0 ? (
            <div className="bento-card p-5 text-center space-y-1.5">
              <History size={22} className="mx-auto" style={{ color: "var(--muted)" }} />
              <div className="text-sm font-semibold">No completed workouts yet</div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Start a workout and tap Finish to save it automatically to your history.
              </p>
            </div>
          ) : (
            completedSessions.map((s) => (
              <Link
                key={s.id}
                href={`/lift/${s.id}`}
                className="bento-card p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{s.name}</div>
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                    {s.completedAt ? formatDisplayDate(s.completedAt) : ""} •{" "}
                    {s.exercises.length} {s.exercises.length === 1 ? "exercise" : "exercises"} •{" "}
                    {s.completedSets} {s.completedSets === 1 ? "set" : "sets"}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs tabular-nums font-bold">
                    {s.totalVolumeKg.toLocaleString()} kg
                  </div>
                  <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                    Tap to view / edit
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}

      {/* EXERCISE LIBRARY TAB */}
      {tab === "exercises" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search exercise, muscle, or equipment..."
                className="w-full min-h-[40px] rounded-xl pl-3 pr-8 text-xs"
              />
              {searchQ && (
                <button
                  type="button"
                  onClick={() => setSearchQ("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1"
                  style={{ color: "var(--muted)" }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <button
              onClick={() => setShowNewEx(true)}
              className="px-3.5 min-h-[40px] rounded-xl text-xs font-bold shrink-0"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              + Exercise
            </button>
          </div>
          <div className="text-[11px] px-0.5" style={{ color: "var(--muted)" }}>
            Showing {filteredExercises.length} {filteredExercises.length === 1 ? "exercise" : "exercises"}
          </div>

          <div className="relative">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 pr-6">
            <button
              onClick={() => setMuscleFilter("")}
              className="px-3 py-1 rounded-full text-[11px] font-medium shrink-0 surface-pill"
              style={!muscleFilter ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" } : undefined}
            >
              All
            </button>
            {ALL_MUSCLES.map((m) => (
              <button
                key={m}
                onClick={() => setMuscleFilter(m)}
                className="px-3 py-1 rounded-full text-[11px] font-medium capitalize shrink-0 surface-pill"
                style={muscleFilter === m ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" } : undefined}
              >
                {m}
              </button>
            ))}
            </div>
            <div
              className="pointer-events-none absolute right-0 top-0 bottom-1 w-8"
              style={{
                background: "linear-gradient(to left, var(--bg), transparent)",
              }}
            />
          </div>

          <div className="space-y-2">
            {filteredExercises.map((ex) => (
              <div key={ex.id} className="bento-card p-2.5 flex items-center gap-3">
                <img
                  src={ex.imageUrl}
                  alt={ex.name}
                  className={`w-20 h-12 rounded-xl object-cover shrink-0 border${ex.imageUrl.startsWith("/exercises/") ? " exercise-svg" : ""}`}
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{ex.name}</div>
                  <div className="text-[11px] capitalize" style={{ color: "var(--muted)" }}>
                    {ex.primaryMuscle} • {ex.equipment}
                    {ex.isCustom ? " • Custom" : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NEW TEMPLATE MODAL */}
      {showNewTpl && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <form
            onSubmit={createTemplate}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto bento-card p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">New Workout Template</h2>
              <button type="button" onClick={() => setShowNewTpl(false)}>
                <X size={18} />
              </button>
            </div>
            <input
              type="text"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Template name (e.g. Upper Hypertrophy)"
              required
              className="w-full rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full rounded-xl px-3 py-2 text-xs"
            />

            {tplPicked.length > 0 && (
              <div className="space-y-1.5">
                {tplPicked.map((p, idx) => (
                  <div key={p.exerciseId} className="surface-pill rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                    <span className="truncate font-medium">{p.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={p.defaultSets}
                        onChange={(e) => {
                          const next = [...tplPicked];
                          next[idx].defaultSets = Number(e.target.value) || 3;
                          setTplPicked(next);
                        }}
                        className="w-12 rounded-lg px-1.5 py-1 text-center tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setTplPicked(tplPicked.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="max-h-48 overflow-y-auto space-y-1.5 border-t pt-2" style={{ borderColor: "var(--border)" }}>
              <input
                type="text"
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder="Search exercises to add..."
                className="w-full min-h-[36px] rounded-lg px-2.5 text-xs"
              />
              {filteredTplExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    if (!tplPicked.some((p) => p.exerciseId === ex.id)) {
                      setTplPicked([...tplPicked, { exerciseId: ex.id, name: ex.name, defaultSets: 3 }]);
                    }
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg surface-pill text-xs flex justify-between"
                >
                  <span>{ex.name}</span>
                  <span className="capitalize" style={{ color: "var(--muted)" }}>{ex.primaryMuscle}</span>
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              Save Template
            </button>
          </form>
        </div>
      )}

      {/* NEW CUSTOM EXERCISE MODAL */}
      {showNewEx && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <form onSubmit={createExercise} className="w-full max-w-md bento-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Add Custom Exercise</h2>
              <button type="button" onClick={() => setShowNewEx(false)}>
                <X size={18} />
              </button>
            </div>
            <input
              type="text"
              value={exName}
              onChange={(e) => setExName(e.target.value)}
              placeholder="Exercise name"
              required
              className="w-full rounded-xl px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <ModernSelect
                value={exMuscle}
                onChange={setExMuscle}
                title="Primary Muscle"
                options={ALL_MUSCLES.map((m) => ({
                  value: m,
                  label: m.charAt(0).toUpperCase() + m.slice(1),
                }))}
                className="w-full min-h-[42px]"
              />
              <ModernSelect
                value={exEquip}
                onChange={setExEquip}
                title="Equipment"
                options={[
                  "barbell",
                  "dumbbell",
                  "cable",
                  "machine",
                  "bodyweight",
                  "kettlebell",
                ].map((eq) => ({
                  value: eq,
                  label: eq.charAt(0).toUpperCase() + eq.slice(1),
                }))}
                className="w-full min-h-[42px]"
              />
            </div>
            <label
              className="w-full py-4 rounded-xl border border-dashed flex flex-col items-center gap-1 cursor-pointer text-xs"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            >
              <Camera size={18} />
              <span>{uploading ? "Uploading..." : exPhotoUrl ? "Photo attached ✓" : "Upload Exercise Photo (optional)"}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleExercisePhoto(e.target.files?.[0])}
              />
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              Save Exercise
            </button>
          </form>
        </div>
      )}
    </AppShell>
  );
}

export default function LiftPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-center">Loading lift...</div>}>
      <LiftPageInner />
    </Suspense>
  );
}
