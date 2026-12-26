"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useTheme } from "@/components/ThemeProvider";
import { Toast } from "@/components/Toast";
import {
  type MacroGoalField,
  type MacroLocks,
  NUTRIENT_CATALOG,
  normalizeSearchText,
  rebalanceMacroGoals,
  recomputeForLocks,
} from "@/lib/nutrients";

interface Profile {
  displayName: string;
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  waterGoalMl: number;
  stepGoal: number;
  themeMode: string;
  healthSyncToken: string;
}

interface NutrientTarget {
  id: string;
  key: string;
  name: string;
  category: string;
  unit: string;
  rdi: number;
  upperLimit: number | null;
  nutrients?: Record<string, number>;
  isCustom: boolean;
}

const SUPPLEMENT_CANDIDATES = NUTRIENT_CATALOG.filter((n) => n.category !== "custom");
const QUICK_PICK_KEYS = [
  "vitaminD",
  "magnesium",
  "zinc",
  "omega3",
  "vitaminC",
  "vitaminB12",
  "vitaminK",
  "iron",
  "calcium",
  "sodium",
  "potassium",
  "caffeine",
];
const CATALOG_BY_KEY = new Map(NUTRIENT_CATALOG.map((n) => [n.key, n]));

function parseNutrientDraft(draft: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(draft)) {
    const n = Number(raw.trim().replace(",", "."));
    if (raw.trim() !== "" && Number.isFinite(n) && n > 0) {
      out[k] = n;
    }
  }
  return out;
}

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [nutrients, setNutrients] = useState<NutrientTarget[]>([]);
  const [toast, setToast] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Macro & calorie locking + auto-fill state
  const [autoBalance, setAutoBalance] = useState(true);
  const [locks, setLocks] = useState<MacroLocks>({
    calories: false,
    protein: false,
    carbs: false,
    fat: false,
  });
  const [overflowKcal, setOverflowKcal] = useState(0);

  // Add custom supplement/nutrient
  const [customName, setCustomName] = useState("");
  const [customUnit, setCustomUnit] = useState("capsule");
  const [customRdi, setCustomRdi] = useState("1");
  const [customUl, setCustomUl] = useState("");
  const [customNutrients, setCustomNutrients] = useState<Record<string, string>>({});
  const [customNutrientQuery, setCustomNutrientQuery] = useState("");

  // Edit existing custom supplement nutrients inline
  const [editingNutrientsId, setEditingNutrientsId] = useState<string | null>(null);
  const [editNutrientsDraft, setEditNutrientsDraft] = useState<Record<string, string>>({});
  const [editNutrientQuery, setEditNutrientQuery] = useState("");

  const load = useCallback(async () => {
    const [sRes, nRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/nutrients"),
    ]);
    if (sRes.ok) {
      const json = await sRes.json();
      setProfile(json.profile);
      setGeminiConfigured(Boolean(json.geminiConfigured));
    }
    if (nRes.ok) {
      setNutrients((await nRes.json()).nutrients || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  }

  async function copyToClipboard(text: string): Promise<boolean> {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall back to execCommand below (e.g. non-HTTPS LAN URLs on iOS Safari)
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.readOnly = true;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      ta.style.fontSize = "16px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async function copySyncToken() {
    if (!profile?.healthSyncToken) {
      flash("No sync token yet — tap regenerate.");
      return;
    }
    const ok = await copyToClipboard(profile.healthSyncToken);
    if (ok) {
      setCopiedToken(true);
      flash("Copied sync token.");
      setTimeout(() => setCopiedToken(false), 2000);
    } else {
      setShowToken(true);
      flash("Token revealed — tap and copy manually.");
    }
  }

  function handleMacroFieldChange(field: MacroGoalField, raw: string) {
    if (!profile) return;
    const val = Number(raw);
    const cleanVal = Number.isFinite(val) && val >= 0 ? val : 0;

    if (!autoBalance) {
      setProfile({ ...profile, [goalKeyFor(field)]: cleanVal });
      setOverflowKcal(0);
      return;
    }

    const res = rebalanceMacroGoals(
      {
        calories: Number(profile.calorieGoal) || 0,
        protein: Number(profile.proteinGoal) || 0,
        carbs: Number(profile.carbsGoal) || 0,
        fat: Number(profile.fatGoal) || 0,
      },
      field,
      cleanVal,
      locks
    );
    setOverflowKcal(res.overflowKcal);
    setProfile({
      ...profile,
      calorieGoal: res.goals.calories,
      proteinGoal: res.goals.protein,
      carbsGoal: res.goals.carbs,
      fatGoal: res.goals.fat,
    });
  }

  function goalKeyFor(field: MacroGoalField): "calorieGoal" | "proteinGoal" | "carbsGoal" | "fatGoal" {
    if (field === "calories") return "calorieGoal";
    if (field === "protein") return "proteinGoal";
    if (field === "carbs") return "carbsGoal";
    return "fatGoal";
  }

  function toggleLock(field: MacroGoalField) {
    if (!profile) return;
    const lockedCount = Object.values(locks).filter(Boolean).length;
    if (!locks[field] && lockedCount >= 3) return; // keep at least 1 field unlocked to auto-fill

    const nextLocks: MacroLocks = { ...locks, [field]: !locks[field] };
    setLocks(nextLocks);

    if (autoBalance) {
      const res = recomputeForLocks(
        {
          calories: Number(profile.calorieGoal) || 0,
          protein: Number(profile.proteinGoal) || 0,
          carbs: Number(profile.carbsGoal) || 0,
          fat: Number(profile.fatGoal) || 0,
        },
        nextLocks
      );
      setOverflowKcal(res.overflowKcal);
      setProfile({
        ...profile,
        calorieGoal: res.goals.calories,
        proteinGoal: res.goals.protein,
        carbsGoal: res.goals.carbs,
        fatGoal: res.goals.fat,
      });
    }
  }

  async function saveGoals(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: profile.displayName,
        calorieGoal: Number(profile.calorieGoal),
        proteinGoal: Number(profile.proteinGoal),
        carbsGoal: Number(profile.carbsGoal),
        fatGoal: Number(profile.fatGoal),
        waterGoalMl: Number(profile.waterGoalMl),
        stepGoal: Number(profile.stepGoal),
        themeMode: theme,
      }),
    });
    // Reload nutrient targets so synced macro RDIs match immediately
    const nRes = await fetch("/api/nutrients");
    if (nRes.ok) {
      setNutrients((await nRes.json()).nutrients || []);
    }
    flash("Daily goals saved.");
  }

  async function updateNutrientTarget(n: NutrientTarget, rdi: number, upperLimit: number | null) {
    await fetch("/api/nutrients", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: n.id, rdi, upperLimit }),
    });
    setNutrients((prev) =>
      prev.map((item) => (item.id === n.id ? { ...item, rdi, upperLimit } : item))
    );
    flash(`Saved ${n.name}.`);
  }

  async function addCustomNutrient(e: React.FormEvent) {
    e.preventDefault();
    if (!customName.trim()) return;
    const nutrientsMap = parseNutrientDraft(customNutrients);
    await fetch("/api/nutrients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: customName.trim(),
        unit: customUnit.trim() || "capsule",
        rdi: Number(customRdi) || 0,
        upperLimit: customUl ? Number(customUl) : null,
        nutrients: nutrientsMap,
      }),
    });
    setCustomName("");
    setCustomUl("");
    setCustomNutrients({});
    setCustomNutrientQuery("");
    flash("Added custom supplement.");
    load();
  }

  async function saveSupplementNutrients(target: NutrientTarget) {
    const nutrientsMap = parseNutrientDraft(editNutrientsDraft);
    const res = await fetch("/api/nutrients", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: target.id, nutrients: nutrientsMap }),
    });
    if (res.ok) {
      setNutrients((prev) =>
        prev.map((item) =>
          item.id === target.id ? { ...item, nutrients: nutrientsMap } : item
        )
      );
      setEditingNutrientsId(null);
      setEditNutrientQuery("");
      flash(`Updated nutrients for ${target.name}.`);
    }
  }

  function renderNutrientPicker(
    draft: Record<string, string>,
    setDraft: React.Dispatch<React.SetStateAction<Record<string, string>>>,
    query: string,
    setQuery: React.Dispatch<React.SetStateAction<string>>,
    unitLabel: string
  ) {
    const selectedKeys = Object.keys(draft);
    const qNorm = normalizeSearchText(query);
    const matches = qNorm
      ? SUPPLEMENT_CANDIDATES.filter((c) => {
          if (selectedKeys.includes(c.key)) return false;
          return normalizeSearchText(`${c.name} ${c.key} ${c.category}`).includes(qNorm);
        }).slice(0, 8)
      : [];
    const quickPicks = QUICK_PICK_KEYS.map((k) => CATALOG_BY_KEY.get(k)).filter(
      (c): c is (typeof SUPPLEMENT_CANDIDATES)[number] =>
        Boolean(c) && !selectedKeys.includes(c!.key)
    );

    return (
      <div className="space-y-2">
        {selectedKeys.length > 0 && (
          <div className="space-y-1.5">
            {selectedKeys.map((key) => {
              const def = CATALOG_BY_KEY.get(key);
              return (
                <div
                  key={key}
                  className="surface-pill rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold truncate flex-1 min-w-0">
                    {def?.name || key}
                  </span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={draft[key] ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    placeholder="0"
                    aria-label={`${def?.name || key} per 1 ${unitLabel}`}
                    className="w-20 min-h-[36px] rounded-lg px-2 text-center tabular-nums text-xs"
                  />
                  <span className="text-[11px] shrink-0 w-9" style={{ color: "var(--muted)" }}>
                    {def?.unit || ""}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${def?.name || key}`}
                    onClick={() =>
                      setDraft((prev) => {
                        const next = { ...prev };
                        delete next[key];
                        return next;
                      })
                    }
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ color: "var(--muted)" }}
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Add micronutrient (e.g. Vitamin D, Magnesium, Zinc, Omega-3)..."
          className="w-full min-h-[38px] rounded-xl px-3 text-xs"
        />

        {qNorm ? (
          matches.length === 0 ? (
            <div className="text-[11px] px-1" style={{ color: "var(--muted)" }}>
              No matching micronutrients.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {matches.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, [c.key]: "" }));
                    setQuery("");
                  }}
                  className="surface-pill rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1"
                >
                  <Plus size={12} /> {c.name} ({c.unit})
                </button>
              ))}
            </div>
          )
        ) : (
          quickPicks.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickPicks.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, [c.key]: "" }))}
                  className="surface-pill rounded-lg px-2 py-1 text-[10px] font-semibold flex items-center gap-1"
                  style={{ color: "var(--muted)" }}
                >
                  <Plus size={11} /> {c.name}
                </button>
              ))}
            </div>
          )
        )}
      </div>
    );
  }

  async function regenerateToken() {
    if (!window.confirm("Generate a new sync token? Your existing iPhone Shortcut will stop working until updated.")) {
      return;
    }
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerateHealthToken: true }),
    });
    if (res.ok) {
      setProfile((await res.json()).profile);
      flash("Generated new Health Sync token.");
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 4) return;
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword }),
    });
    setNewPassword("");
    flash("Password updated.");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://your-host";
  const maskedToken = profile?.healthSyncToken
    ? `${profile.healthSyncToken.slice(0, 6)}••••••••••••`
    : "—";

  return (
    <AppShell
      title="Settings"
      subtitle="Goals, RDI/UL & Apple Health Sync"
      hideSettingsButton
    >
      {/* Appearance & Status */}
      <section className="bento-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Theme</h2>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Titanium Monochrome
            </p>
          </div>
          <div className="flex p-1 rounded-xl surface-pill text-xs font-semibold">
            {(["dark", "light"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setTheme(m)}
                className="px-4 min-h-[36px] rounded-lg capitalize"
                style={
                  theme === m
                    ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                    : { color: "var(--muted)" }
                }
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <div
          className="text-xs flex justify-between pt-2 border-t"
          style={{ borderColor: "var(--border)" }}
        >
          <span style={{ color: "var(--muted)" }}>AI Food Scanner</span>
          <span
            className="font-semibold"
            style={{ color: geminiConfigured ? "var(--status-ok)" : "var(--status-low)" }}
          >
            {geminiConfigured ? "Enabled" : "Not configured (optional)"}
          </span>
        </div>
      </section>

      {/* Daily Goals with Macro & Calorie Locking + Auto-Fill */}
      {profile && (() => {
        const lockedCount = Object.values(locks).filter(Boolean).length;
        const pKcal = Math.round((Number(profile.proteinGoal) || 0) * 4);
        const cKcal = Math.round((Number(profile.carbsGoal) || 0) * 4);
        const fKcal = Math.round((Number(profile.fatGoal) || 0) * 9);
        const totalMacroKcal = pKcal + cKcal + fKcal;
        const pctBase = totalMacroKcal > 0 ? totalMacroKcal : 1;
        const pPct = Math.round((pKcal / pctBase) * 100);
        const cPct = Math.round((cKcal / pctBase) * 100);
        const fPct = Math.max(0, 100 - pPct - cPct);

        const macroFields: Array<{ field: MacroGoalField; label: string; key: "calorieGoal" | "proteinGoal" | "carbsGoal" | "fatGoal" }> = [
          { field: "calories", label: "Calories (kcal)", key: "calorieGoal" },
          { field: "protein", label: "Protein (g)", key: "proteinGoal" },
          { field: "carbs", label: "Carbs (g)", key: "carbsGoal" },
          { field: "fat", label: "Fat (g)", key: "fatGoal" },
        ];

        return (
          <form onSubmit={saveGoals} className="bento-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Daily Goals</h2>
                <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                  Lock up to 3 fields — the 4th auto-fills the rest.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !autoBalance;
                  setAutoBalance(next);
                  if (!next) setOverflowKcal(0);
                }}
                className="px-2.5 min-h-[32px] rounded-full text-[11px] font-semibold surface-pill shrink-0"
                style={
                  autoBalance
                    ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                    : { color: "var(--muted)" }
                }
              >
                Auto-fill {autoBalance ? "ON" : "OFF"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {macroFields.map(({ field, label, key }) => {
                const isLocked = locks[field];
                const isAuto = autoBalance && lockedCount === 3 && !isLocked;
                const disableLockBtn = !isLocked && lockedCount >= 3;

                return (
                  <div key={field} className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span style={{ color: "var(--muted)" }}>{label}</span>
                      {isAuto && (
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "var(--surface)",
                            color: "var(--status-ok)",
                          }}
                        >
                          Auto
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={profile[key]}
                        onChange={(e) => handleMacroFieldChange(field, e.target.value)}
                        aria-label={label}
                        className="flex-1 min-w-0 min-h-[42px] rounded-xl px-3 py-2 tabular-nums text-sm"
                        style={
                          isAuto
                            ? { borderColor: "var(--status-ok)" }
                            : undefined
                        }
                      />
                      <button
                        type="button"
                        onClick={() => toggleLock(field)}
                        disabled={disableLockBtn}
                        aria-label={isLocked ? `Unlock ${field}` : `Lock ${field}`}
                        title={
                          disableLockBtn
                            ? "Unlock another field first"
                            : isLocked
                            ? `Unlock ${field}`
                            : `Lock ${field}`
                        }
                        className="w-10 h-[42px] rounded-xl surface-pill flex items-center justify-center shrink-0 disabled:opacity-35"
                        style={
                          isLocked
                            ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                            : { color: "var(--muted)" }
                        }
                      >
                        {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                      </button>
                    </div>
                  </div>
                );
              })}

              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>Water (ml)</span>
                <input
                  type="number"
                  value={profile.waterGoalMl}
                  onChange={(e) =>
                    setProfile({ ...profile, waterGoalMl: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] rounded-xl px-3 py-2 tabular-nums text-sm"
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>Steps</span>
                <input
                  type="number"
                  value={profile.stepGoal}
                  onChange={(e) =>
                    setProfile({ ...profile, stepGoal: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] rounded-xl px-3 py-2 tabular-nums text-sm"
                />
              </label>
            </div>

            {/* Live Macro Calorie Breakdown */}
            <div className="surface-pill rounded-xl p-3 space-y-2 text-[11px]">
              <div className="h-2 rounded-full overflow-hidden flex gap-0.5" style={{ backgroundColor: "var(--card)" }}>
                <div style={{ width: `${pPct}%`, backgroundColor: "var(--primary)" }} />
                <div style={{ width: `${cPct}%`, backgroundColor: "var(--secondary)" }} />
                <div style={{ width: `${fPct}%`, backgroundColor: "var(--muted)" }} />
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 tabular-nums">
                <span>P {pKcal} ({pPct}%)</span>
                <span>C {cKcal} ({cPct}%)</span>
                <span>F {fKcal} ({fPct}%)</span>
                <strong style={{ color: "var(--text)" }}>= {totalMacroKcal} kcal</strong>
              </div>
            </div>

            {overflowKcal > 0 && (
              <div className="text-xs font-medium" style={{ color: "var(--status-ul)" }}>
                Locked macros exceed your calorie target by {overflowKcal} kcal.
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              Save Daily Goals
            </button>
          </form>
        );
      })()}

      {/* Apple Health (Garmin) iOS Shortcut Setup */}
      <section id="health-sync" className="bento-card p-4 space-y-3">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Smartphone size={16} /> Apple Health / Garmin Shortcut Sync
        </div>
        <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
          Garmin Connect syncs steps, calories, sleep &amp; HR into Apple Health. Point an iPhone Shortcuts Automation to:
        </p>
        <div className="surface-pill rounded-xl p-3 text-[11px] font-mono break-all">
          POST {origin}/api/sync/health
        </div>
        <div className="flex items-center gap-2">
          <div
            className={`flex-1 surface-pill rounded-xl px-3 py-2.5 text-[11px] font-mono ${
              showToken ? "select-all break-all" : "truncate"
            }`}
          >
            {showToken ? profile?.healthSyncToken || "—" : maskedToken}
          </div>
          <button
            type="button"
            onClick={() => setShowToken((v) => !v)}
            className="w-10 h-10 rounded-xl surface-pill flex items-center justify-center shrink-0"
            aria-label={showToken ? "Hide sync token" : "Show sync token"}
          >
            {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <button
            type="button"
            onClick={copySyncToken}
            className="w-10 h-10 rounded-xl surface-pill flex items-center justify-center shrink-0"
            aria-label={copiedToken ? "Copied sync token" : "Copy token"}
          >
            {copiedToken ? (
              <Check size={15} style={{ color: "var(--status-ok)" }} />
            ) : (
              <Copy size={15} />
            )}
          </button>
          <button
            type="button"
            onClick={regenerateToken}
            className="w-10 h-10 rounded-xl surface-pill flex items-center justify-center shrink-0"
            aria-label="Regenerate token"
          >
            <RefreshCw size={15} />
          </button>
        </div>
        <pre
          className="surface-pill rounded-xl p-3 text-[10px] font-mono overflow-x-auto"
          style={{ color: "var(--muted)" }}
        >
{`{
  "date": "2026-12-23",
  "steps": 9840,
  "activeKcal": 620,
  "basalKcal": 1850,
  "restingHr": 52,
  "weightKg": 82.4
}`}
        </pre>
      </section>

      {/* Add Custom Supplement / Nutrient */}
      <form onSubmit={addCustomNutrient} className="bento-card p-4 space-y-3">
        <h2 className="text-sm font-bold">Add Custom Supplement / Nutrient</h2>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="col-span-2 space-y-1">
            <span style={{ color: "var(--muted)" }}>Name</span>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g., Omega-3 Capsule"
              className="w-full min-h-[42px] rounded-xl px-3 py-2 text-sm"
              required
            />
          </label>
          <label className="space-y-1">
            <span style={{ color: "var(--muted)" }}>Unit</span>
            <input
              type="text"
              value={customUnit}
              onChange={(e) => setCustomUnit(e.target.value)}
              placeholder="capsule, tablet, g, ml"
              className="w-full min-h-[42px] rounded-xl px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span style={{ color: "var(--muted)" }}>Daily Target (RDI)</span>
            <input
              type="number"
              step="0.1"
              value={customRdi}
              onChange={(e) => setCustomRdi(e.target.value)}
              placeholder="e.g., 1"
              className="w-full min-h-[42px] rounded-xl px-3 py-2 tabular-nums text-sm"
            />
          </label>
          <label className="col-span-2 space-y-1">
            <span style={{ color: "var(--muted)" }}>Upper Limit (optional)</span>
            <input
              type="number"
              step="0.1"
              value={customUl}
              onChange={(e) => setCustomUl(e.target.value)}
              placeholder="Leave blank if no upper limit"
              className="w-full min-h-[42px] rounded-xl px-3 py-2 tabular-nums text-sm"
            />
          </label>
        </div>

        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border)" }}>
          <div className="text-xs font-semibold">
            Nutrients contributed per 1 {customUnit.trim() || "unit"} (optional)
          </div>
          <p className="text-[11px]" style={{ color: "var(--muted)" }}>
            Example: Vitamin D3 capsule → add Vitamin D = 50 µg so logging it updates your daily Vitamin D total.
          </p>
          {renderNutrientPicker(
            customNutrients,
            setCustomNutrients,
            customNutrientQuery,
            setCustomNutrientQuery,
            customUnit.trim() || "unit"
          )}
        </div>

        <button
          type="submit"
          className="w-full min-h-[44px] rounded-xl text-xs font-bold"
          style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
        >
          Add Supplement
        </button>
      </form>

      {/* Editable RDI & Upper Limits Table (no nested scroll trap!) */}
      <section className="bento-card p-4 space-y-2.5">
        <div className="space-y-0.5">
          <h2 className="text-sm font-bold">Daily Nutrient Targets &amp; Upper Limits</h2>
          <p className="text-[11px]" style={{ color: "var(--muted)" }}>
            Based on Nordic NNR 2023. Values auto-save when you leave a box.
          </p>
        </div>

        <div
          className="grid grid-cols-12 gap-2 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider"
          style={{ color: "var(--muted)" }}
        >
          <span className="col-span-6">Nutrient</span>
          <span className="col-span-3 text-center">Target</span>
          <span className="col-span-3 text-center">Upper Limit</span>
        </div>

        <div className="space-y-1.5">
          {nutrients.map((n) => {
            const contribEntries = Object.entries(n.nutrients || {}).filter(([, v]) => v > 0);
            const isEditing = editingNutrientsId === n.id;
            return (
              <div
                key={`${n.id}-${n.rdi}-${n.upperLimit ?? ""}`}
                className="surface-pill rounded-xl px-2.5 py-2 space-y-2 text-xs"
              >
                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6 min-w-0 flex items-center gap-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{n.name}</div>
                      <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                        {n.unit} • {n.category}
                      </div>
                    </div>
                    {n.category === "custom" && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingNutrientsId(null);
                            setEditNutrientQuery("");
                          } else {
                            const draft: Record<string, string> = {};
                            for (const [k, v] of contribEntries) draft[k] = String(v);
                            setEditNutrientsDraft(draft);
                            setEditNutrientQuery("");
                            setEditingNutrientsId(n.id);
                          }
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-semibold shrink-0 border"
                        style={{
                          borderColor: isEditing ? "var(--primary)" : "var(--border)",
                          color: isEditing ? "var(--primary)" : "var(--muted)",
                        }}
                      >
                        Nutrients
                      </button>
                    )}
                    {n.isCustom && (
                      <button
                        type="button"
                        aria-label={`Delete ${n.name}`}
                        onClick={async () => {
                          await fetch(`/api/nutrients?id=${n.id}`, { method: "DELETE" });
                          load();
                        }}
                        className="p-1.5 shrink-0"
                        style={{ color: "var(--muted)" }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.1"
                    defaultValue={n.rdi}
                    aria-label={`${n.name} target`}
                    onBlur={(e) => updateNutrientTarget(n, Number(e.target.value) || 0, n.upperLimit)}
                    className="col-span-3 min-h-[40px] rounded-lg px-1.5 text-center tabular-nums text-xs"
                  />
                  <input
                    type="number"
                    step="0.1"
                    defaultValue={n.upperLimit ?? ""}
                    placeholder="—"
                    aria-label={`${n.name} upper limit`}
                    onBlur={(e) =>
                      updateNutrientTarget(
                        n,
                        n.rdi,
                        e.target.value === "" ? null : Number(e.target.value)
                      )
                    }
                    className="col-span-3 min-h-[40px] rounded-lg px-1.5 text-center tabular-nums text-xs"
                  />
                </div>

                {n.category === "custom" && !isEditing && contribEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1 text-[10px]" style={{ color: "var(--muted)" }}>
                    <span>Per 1 {n.unit}:</span>
                    {contribEntries.map(([k, v]) => {
                      const def = CATALOG_BY_KEY.get(k);
                      return (
                        <span
                          key={k}
                          className="px-1.5 py-0.5 rounded-md tabular-nums font-semibold"
                          style={{ backgroundColor: "var(--card)", color: "var(--text)" }}
                        >
                          {def?.name || k} +{v} {def?.unit || ""}
                        </span>
                      );
                    })}
                  </div>
                )}

                {isEditing && (
                  <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border)" }}>
                    <div className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
                      Nutrients added per 1 {n.unit}
                    </div>
                    {renderNutrientPicker(
                      editNutrientsDraft,
                      setEditNutrientsDraft,
                      editNutrientQuery,
                      setEditNutrientQuery,
                      n.unit
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNutrientsId(null);
                          setEditNutrientQuery("");
                        }}
                        className="min-h-[36px] rounded-xl text-[11px] font-semibold border"
                        style={{ borderColor: "var(--border)" }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveSupplementNutrients(n)}
                        className="min-h-[36px] rounded-xl text-[11px] font-bold"
                        style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                      >
                        Save Nutrients
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Export Backup & Account */}
      <section className="bento-card p-4 space-y-3">
        <h2 className="text-sm font-bold">Backup &amp; Account</h2>
        <div className="grid grid-cols-2 gap-2">
          <a
            href="/api/export?format=json"
            className="surface-pill rounded-xl min-h-[42px] flex items-center justify-center gap-1.5 text-xs font-semibold"
          >
            <Download size={14} /> Export JSON
          </a>
          <a
            href="/api/export?format=csv"
            className="surface-pill rounded-xl min-h-[42px] flex items-center justify-center gap-1.5 text-xs font-semibold"
          >
            <Download size={14} /> Export CSV
          </a>
        </div>

        <form
          onSubmit={changePassword}
          className="flex gap-2 pt-2 border-t"
          style={{ borderColor: "var(--border)" }}
        >
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New login password..."
            className="flex-1 min-h-[42px] rounded-xl px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="px-4 min-h-[42px] rounded-xl surface-pill text-xs font-semibold"
          >
            Update
          </button>
        </form>

        <button
          onClick={logout}
          className="w-full min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border"
          style={{ borderColor: "var(--status-ul)", color: "var(--status-ul)" }}
        >
          <LogOut size={14} /> Sign Out
        </button>
      </section>

      <Toast message={toast} />
    </AppShell>
  );
}
