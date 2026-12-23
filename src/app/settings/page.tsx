"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, LogOut, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useTheme } from "@/components/ThemeProvider";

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
  isCustom: boolean;
}

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [geminiModel, setGeminiModel] = useState("gemini-helium");
  const [nutrients, setNutrients] = useState<NutrientTarget[]>([]);
  const [toast, setToast] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Add custom supplement/nutrient
  const [customName, setCustomName] = useState("");
  const [customUnit, setCustomUnit] = useState("g");
  const [customRdi, setCustomRdi] = useState("5");
  const [customUl, setCustomUl] = useState("");

  const load = useCallback(async () => {
    const [sRes, nRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/nutrients"),
    ]);
    if (sRes.ok) {
      const json = await sRes.json();
      setProfile(json.profile);
      setGeminiConfigured(Boolean(json.geminiConfigured));
      setGeminiModel(json.geminiModel || "gemini-helium");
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
    flash("Goals saved.");
  }

  async function updateNutrientTarget(n: NutrientTarget, rdi: number, upperLimit: number | null) {
    await fetch("/api/nutrients", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: n.id, rdi, upperLimit }),
    });
    flash(`Updated ${n.name}.`);
  }

  async function addCustomNutrient(e: React.FormEvent) {
    e.preventDefault();
    if (!customName.trim()) return;
    await fetch("/api/nutrients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: customName.trim(),
        unit: customUnit.trim() || "g",
        rdi: Number(customRdi) || 0,
        upperLimit: customUl ? Number(customUl) : null,
      }),
    });
    setCustomName("");
    setCustomUl("");
    flash("Added custom nutrient.");
    load();
  }

  async function regenerateToken() {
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

  return (
    <AppShell title="Settings" subtitle="Goals, RDI/UL & Apple Health Sync">
      {toast && (
        <div className="surface-pill rounded-xl px-3.5 py-2 text-xs font-medium text-center">
          {toast}
        </div>
      )}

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
                className="px-3 py-1 rounded-lg capitalize"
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
        <div className="text-xs flex justify-between pt-2 border-t" style={{ borderColor: "var(--border)" }}>
          <span style={{ color: "var(--muted)" }}>Gemini AI Status ({geminiModel})</span>
          <span
            className="font-semibold"
            style={{ color: geminiConfigured ? "var(--status-ok)" : "var(--status-low)" }}
          >
            {geminiConfigured ? "API Key Configured" : "Missing GEMINI_API_KEY in .env"}
          </span>
        </div>
      </section>

      {/* Daily Goals */}
      {profile && (
        <form onSubmit={saveGoals} className="bento-card p-4 space-y-3">
          <h2 className="text-sm font-bold">Daily Goals</h2>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {[
              ["Calories (kcal)", "calorieGoal"],
              ["Protein (g)", "proteinGoal"],
              ["Carbs (g)", "carbsGoal"],
              ["Fat (g)", "fatGoal"],
              ["Water (ml)", "waterGoalMl"],
              ["Steps", "stepGoal"],
            ].map(([label, key]) => (
              <label key={key} className="space-y-1">
                <span style={{ color: "var(--muted)" }}>{label}</span>
                <input
                  type="number"
                  value={profile[key as keyof Profile]}
                  onChange={(e) =>
                    setProfile({ ...profile, [key]: Number(e.target.value) })
                  }
                  className="w-full rounded-xl px-3 py-2 font-mono"
                />
              </label>
            ))}
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl text-xs font-bold"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            Save Daily Goals
          </button>
        </form>
      )}

      {/* Apple Health (Garmin) iOS Shortcut Setup */}
      <section id="health-sync" className="bento-card p-4 space-y-3">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Smartphone size={16} /> Apple Health / Garmin Shortcut Sync
        </div>
        <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
          Garmin Connect syncs steps, calories, sleep &amp; HR into Apple Health. Use an iPhone Shortcuts Automation to POST those daily metrics to LIFTER:
        </p>
        <div className="surface-pill rounded-xl p-2.5 text-[11px] font-mono break-all">
          POST {origin}/api/sync/health
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 surface-pill rounded-xl px-2.5 py-2 text-[11px] font-mono truncate">
            Bearer {profile?.healthSyncToken || "—"}
          </div>
          <button
            onClick={() => {
              if (profile?.healthSyncToken) {
                navigator.clipboard.writeText(profile.healthSyncToken);
                flash("Copied sync token.");
              }
            }}
            className="p-2 rounded-xl surface-pill"
            aria-label="Copy token"
          >
            <Copy size={14} />
          </button>
          <button
            onClick={regenerateToken}
            className="p-2 rounded-xl surface-pill"
            aria-label="Regenerate token"
          >
            <RefreshCw size={14} />
          </button>
        </div>
        <pre
          className="surface-pill rounded-xl p-2.5 text-[10px] font-mono overflow-x-auto"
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
        <p className="text-[11px]" style={{ color: "var(--muted)" }}>
          Full step-by-step instructions are in <code>docs/APPLE_HEALTH_SHORTCUT.md</code>.
        </p>
      </section>

      {/* Add Custom Supplement / Nutrient */}
      <form onSubmit={addCustomNutrient} className="bento-card p-4 space-y-3">
        <h2 className="text-sm font-bold">Add Custom Supplement / Nutrient</h2>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Name (e.g., Omega-3 Pill)"
            className="col-span-2 rounded-xl px-3 py-2"
            required
          />
          <input
            type="text"
            value={customUnit}
            onChange={(e) => setCustomUnit(e.target.value)}
            placeholder="Unit (g, mg, µg)"
            className="rounded-xl px-3 py-2"
          />
          <input
            type="number"
            step="0.1"
            value={customRdi}
            onChange={(e) => setCustomRdi(e.target.value)}
            placeholder="Daily RDI"
            className="rounded-xl px-3 py-2 font-mono"
          />
          <input
            type="number"
            step="0.1"
            value={customUl}
            onChange={(e) => setCustomUl(e.target.value)}
            placeholder="Upper Limit (optional)"
            className="col-span-2 rounded-xl px-3 py-2 font-mono"
          />
        </div>
        <button
          type="submit"
          className="w-full py-2 rounded-xl text-xs font-bold"
          style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
        >
          Add Nutrient Target
        </button>
      </form>

      {/* Editable RDI & Upper Limits Table */}
      <section className="bento-card p-4 space-y-2.5">
        <h2 className="text-sm font-bold">RDI &amp; Upper Limit Targets (NNR 2023)</h2>
        <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
          {nutrients.map((n) => (
            <div
              key={n.id}
              className="surface-pill rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{n.name}</div>
                <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                  {n.unit} • {n.category}
                </div>
              </div>
              <input
                type="number"
                step="0.1"
                defaultValue={n.rdi}
                title="RDI"
                onBlur={(e) => updateNutrientTarget(n, Number(e.target.value) || 0, n.upperLimit)}
                className="w-16 rounded-lg px-1.5 py-1 text-center font-mono text-[11px]"
              />
              <input
                type="number"
                step="0.1"
                defaultValue={n.upperLimit ?? ""}
                placeholder="UL"
                title="Upper Limit"
                onBlur={(e) =>
                  updateNutrientTarget(
                    n,
                    n.rdi,
                    e.target.value === "" ? null : Number(e.target.value)
                  )
                }
                className="w-16 rounded-lg px-1.5 py-1 text-center font-mono text-[11px]"
              />
              {n.isCustom && (
                <button
                  onClick={async () => {
                    await fetch(`/api/nutrients?id=${n.id}`, { method: "DELETE" });
                    load();
                  }}
                  style={{ color: "var(--muted)" }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Export Backup & Account */}
      <section className="bento-card p-4 space-y-3">
        <h2 className="text-sm font-bold">Backup &amp; Account</h2>
        <div className="grid grid-cols-2 gap-2">
          <a
            href="/api/export?format=json"
            className="surface-pill rounded-xl py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold"
          >
            <Download size={14} /> Export JSON
          </a>
          <a
            href="/api/export?format=csv"
            className="surface-pill rounded-xl py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold"
          >
            <Download size={14} /> Export CSV
          </a>
        </div>

        <form onSubmit={changePassword} className="flex gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New login password..."
            className="flex-1 rounded-xl px-3 py-2 text-xs"
          />
          <button type="submit" className="px-3 py-2 rounded-xl surface-pill text-xs font-semibold">
            Update
          </button>
        </form>

        <button
          onClick={logout}
          className="w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border"
          style={{ borderColor: "var(--status-ul)", color: "var(--status-ul)" }}
        >
          <LogOut size={14} /> Sign Out
        </button>
      </section>
    </AppShell>
  );
}
