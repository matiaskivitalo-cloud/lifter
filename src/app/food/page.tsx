"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { GeminiFoodModal } from "@/components/GeminiFoodModal";
import {
  CATEGORY_LABELS,
  type NutrientCategory,
  type NutrientRatioResult,
  shiftIsoDate,
  todayIsoDate,
} from "@/lib/nutrients";

interface FoodEntry {
  id: string;
  customName: string;
  grams: number;
  nutrients: Record<string, number>;
}

interface MealGroup {
  id: string;
  name: string;
  entries: FoodEntry[];
}

interface NutrientStatusItem {
  id: string;
  key: string;
  name: string;
  category: NutrientCategory;
  unit: string;
  rdi: number;
  upperLimit: number | null;
  amount: number;
  pct: number;
  status: "ul_exceeded" | "met" | "approaching" | "low";
}

interface SearchFood {
  id?: string;
  externalId?: string;
  name: string;
  brand?: string | null;
  barcode?: string | null;
  source: string;
  servingSizeG: number;
  servingLabel: string;
  nutrientsPer100g: Record<string, number>;
}

function FoodPageInner() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "rdi" ? "rdi" : "meals";
  const [tab, setTab] = useState<"meals" | "rdi" | "saved">(initialTab);
  const [date, setDate] = useState(todayIsoDate());
  const [mealGroups, setMealGroups] = useState<MealGroup[]>([]);
  const [nutrientStatuses, setNutrientStatuses] = useState<NutrientStatusItem[]>([]);
  const [ratios, setRatios] = useState<NutrientRatioResult[]>([]);
  const [savedMeals, setSavedMeals] = useState<Array<{ id: string; name: string; totals: Record<string, number> }>>([]);
  const [newGroupName, setNewGroupName] = useState("");
  const [activeGroupId, setActiveGroupId] = useState<string>("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  // Add food modal state
  const [showAddFood, setShowAddFood] = useState(searchParams.get("quick") === "1");
  const [searchQuery, setSearchQuery] = useState("");
  const [localResults, setLocalResults] = useState<SearchFood[]>([]);
  const [externalResults, setExternalResults] = useState<SearchFood[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<SearchFood | null>(null);
  const [grams, setGrams] = useState("100");
  const [toast, setToast] = useState("");

  // Barcode & Gemini modals
  const [showBarcode, setShowBarcode] = useState(false);
  const [geminiState, setGeminiState] = useState<{
    open: boolean;
    mode: "ingredient" | "label" | "meal";
    query?: string;
    barcode?: string;
  }>({ open: false, mode: "ingredient" });

  const loadData = useCallback(async (targetDate: string) => {
    const [dashRes, savedRes] = await Promise.all([
      fetch(`/api/dashboard?date=${targetDate}`),
      fetch("/api/saved-meals"),
    ]);
    if (dashRes.ok) {
      const d = await dashRes.json();
      setMealGroups(d.mealGroups || []);
      setNutrientStatuses(d.nutrientStatuses || []);
      setRatios(d.ratios || []);
      if (!activeGroupId && d.mealGroups?.[0]?.id) {
        setActiveGroupId(d.mealGroups[0].id);
      }
    }
    if (savedRes.ok) {
      const s = await savedRes.json();
      setSavedMeals(s.savedMeals || []);
    }
  }, [activeGroupId]);

  useEffect(() => {
    loadData(date);
  }, [date, loadData]);

  useEffect(() => {
    if (!showAddFood) return;
    fetch(`/api/foods?q=${encodeURIComponent(searchQuery)}`)
      .then((r) => r.json())
      .then((d) => setLocalResults(d.local || []))
      .catch(() => {});
  }, [showAddFood, searchQuery]);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  async function ensureGroupId(): Promise<string> {
    if (activeGroupId && mealGroups.some((g) => g.id === activeGroupId)) {
      return activeGroupId;
    }
    if (mealGroups[0]?.id) return mealGroups[0].id;
    const res = await fetch("/api/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "create_group", date, name: "Meal 1" }),
    });
    const json = await res.json();
    const id = json?.group?.id || "";
    setActiveGroupId(id);
    return id;
  }

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const res = await fetch("/api/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "create_group", date, name: newGroupName.trim() }),
    });
    const json = await res.json();
    if (json?.group?.id) setActiveGroupId(json.group.id);
    setNewGroupName("");
    loadData(date);
  }

  async function renameGroup(id: string) {
    if (!renameText.trim()) {
      setRenamingId(null);
      return;
    }
    await fetch("/api/meals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "rename_group", id, name: renameText.trim() }),
    });
    setRenamingId(null);
    loadData(date);
  }

  async function deleteGroup(id: string) {
    await fetch(`/api/meals?type=group&id=${id}`, { method: "DELETE" });
    if (activeGroupId === id) setActiveGroupId("");
    loadData(date);
  }

  async function deleteEntry(id: string) {
    await fetch(`/api/meals?type=entry&id=${id}`, { method: "DELETE" });
    loadData(date);
  }

  async function copyYesterday() {
    const res = await fetch("/api/meals/copy-yesterday", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date }),
    });
    const json = await res.json();
    if (json.copiedEntries > 0) {
      flash(`Copied ${json.copiedEntries} entries from yesterday.`);
    } else {
      flash(json.message || "Nothing to copy from yesterday.");
    }
    loadData(date);
  }

  async function searchExternal() {
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/foods?q=${encodeURIComponent(searchQuery)}&external=true`);
      const json = await res.json();
      setLocalResults(json.local || []);
      setExternalResults(json.external || []);
    } finally {
      setSearching(false);
    }
  }

  async function logSelectedFood(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFood) return;
    const g = Number(grams);
    if (!Number.isFinite(g) || g <= 0) return;

    const groupId = await ensureGroupId();
    let foodItemId = selectedFood.id;

    // Save external food into local DB first for fast reuse
    if (!foodItemId) {
      const saveRes = await fetch("/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selectedFood.name,
          brand: selectedFood.brand,
          barcode: selectedFood.barcode,
          source: selectedFood.source === "off" || selectedFood.source === "usda" ? selectedFood.source : "custom",
          servingSizeG: selectedFood.servingSizeG || 100,
          servingLabel: selectedFood.servingLabel || "100g",
          nutrientsPer100g: selectedFood.nutrientsPer100g,
        }),
      });
      const saveJson = await saveRes.json();
      foodItemId = saveJson?.food?.id;
    }

    await fetch("/api/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "log_food",
        mealGroupId: groupId,
        date,
        foodItemId,
        customName: selectedFood.name,
        grams: g,
        nutrientsPer100g: selectedFood.nutrientsPer100g,
      }),
    });

    setSelectedFood(null);
    setShowAddFood(false);
    flash(`Logged ${g}g ${selectedFood.name}`);
    loadData(date);
  }

  async function handleBarcodeDetected(barcode: string) {
    setShowBarcode(false);
    flash(`Looking up barcode ${barcode}...`);
    const res = await fetch(`/api/foods/barcode/${encodeURIComponent(barcode)}`);
    const json = await res.json();
    if (json.found && json.food) {
      setSelectedFood(json.food);
      setGrams(String(json.food.servingSizeG || 100));
      setShowAddFood(true);
    } else {
      // Offer immediate Gemini fallback with barcode context
      setGeminiState({ open: true, mode: "ingredient", query: "", barcode });
      flash("Barcode not found — try Gemini lookup or Label Photo.");
    }
  }

  const categoriesOrder: NutrientCategory[] = [
    "macro",
    "fat",
    "vitamin",
    "mineral",
    "amino",
    "other",
    "custom",
  ];

  function statusColor(status: NutrientStatusItem["status"]): string {
    if (status === "ul_exceeded") return "var(--status-ul)";
    if (status === "met") return "var(--status-ok)";
    if (status === "low") return "var(--status-low)";
    return "var(--status-mid)";
  }

  return (
    <AppShell
      title="Nutrition"
      subtitle={date}
      onQuickAdd={() => setShowAddFood(true)}
      rightSlot={
        <div className="flex items-center surface-pill rounded-full">
          <button
            onClick={() => setDate(shiftIsoDate(date, -1))}
            className="w-8 h-8 flex items-center justify-center"
            aria-label="Previous day"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => setDate(shiftIsoDate(date, 1))}
            disabled={date === todayIsoDate()}
            className="w-8 h-8 flex items-center justify-center disabled:opacity-30"
            aria-label="Next day"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      }
    >
      {toast && (
        <div className="surface-pill rounded-xl px-3.5 py-2 text-xs font-medium text-center">
          {toast}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl surface-pill text-xs font-semibold">
        {(
          [
            ["meals", "Meals"],
            ["rdi", "RDI & Ratios"],
            ["saved", "Saved Meals"],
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

      {/* MEALS TAB */}
      {tab === "meals" && (
        <div className="space-y-3.5">
          {/* Quick Action Strip */}
          <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold">
            <button
              onClick={() => setShowAddFood(true)}
              className="bento-card py-2.5 flex flex-col items-center gap-1"
            >
              <Plus size={15} /> Add Food
            </button>
            <button
              onClick={() => setShowBarcode(true)}
              className="bento-card py-2.5 flex flex-col items-center gap-1"
            >
              <Camera size={15} /> Barcode
            </button>
            <button
              onClick={() => setGeminiState({ open: true, mode: "label" })}
              className="bento-card py-2.5 flex flex-col items-center gap-1"
            >
              <Sparkles size={15} /> AI Label
            </button>
            <button
              onClick={copyYesterday}
              className="bento-card py-2.5 flex flex-col items-center gap-1"
            >
              <Copy size={15} /> Copy Yest.
            </button>
          </div>

          {/* Flexible Meal Groups */}
          {mealGroups.length === 0 && (
            <div className="bento-card p-5 text-center space-y-2">
              <div className="text-sm font-semibold">No meal groups for {date}</div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Create flexible meal groups below (e.g. Breakfast, Pre-Workout, Dinner) or copy yesterday&apos;s meals.
              </p>
            </div>
          )}

          {mealGroups.map((group) => {
            const groupKcal = Math.round(
              group.entries.reduce((s, e) => s + (e.nutrients.calories ?? 0), 0)
            );
            return (
              <section key={group.id} className="bento-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  {renamingId === group.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        renameGroup(group.id);
                      }}
                      className="flex items-center gap-1.5 flex-1"
                    >
                      <input
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        autoFocus
                        className="flex-1 rounded-lg px-2 py-1 text-xs"
                      />
                      <button type="submit" className="text-xs font-bold">
                        Save
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-sm font-bold truncate">{group.name}</h2>
                      <span className="text-xs font-mono" style={{ color: "var(--muted)" }}>
                        {groupKcal} kcal
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setRenamingId(group.id);
                        setRenameText(group.name);
                      }}
                      aria-label="Rename meal group"
                      className="p-1.5 rounded-lg surface-pill"
                    >
                      <Edit2 size={12} />
                    </button>
                    <button
                      onClick={() => deleteGroup(group.id)}
                      aria-label="Delete meal group"
                      className="p-1.5 rounded-lg surface-pill"
                    >
                      <Trash2 size={12} />
                    </button>
                    <button
                      onClick={() => {
                        setActiveGroupId(group.id);
                        setShowAddFood(true);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
                      style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {group.entries.length === 0 ? (
                  <div className="text-xs py-1" style={{ color: "var(--muted)" }}>
                    Empty meal slot.
                  </div>
                ) : (
                  <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                    {group.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{entry.customName}</div>
                          <div className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                            {entry.grams}g • P {Math.round(entry.nutrients.protein ?? 0)}g • C{" "}
                            {Math.round(entry.nutrients.carbs ?? 0)}g • F{" "}
                            {Math.round(entry.nutrients.fat ?? 0)}g
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold">
                            {Math.round(entry.nutrients.calories ?? 0)}
                          </span>
                          <button
                            onClick={() => deleteEntry(entry.id)}
                            aria-label="Delete entry"
                            style={{ color: "var(--muted)" }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          {/* Create Flexible Meal Group */}
          <form onSubmit={createGroup} className="flex gap-2">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="New meal group (e.g., Breakfast, Post-Workout)..."
              className="flex-1 rounded-xl px-3.5 py-2.5 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl text-xs font-bold shrink-0"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              + Group
            </button>
          </form>
        </div>
      )}

      {/* RDI & RATIOS TAB */}
      {tab === "rdi" && (
        <div className="space-y-3.5">
          {/* Status Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] px-1">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-ok)" }} />
              Met (≥100%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-low)" }} />
              Low (&lt;75%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-ul)" }} />
              Upper Limit Exceeded
            </span>
          </div>

          {/* Nutrient Ratios Card */}
          <section className="bento-card p-4 space-y-2.5">
            <h2 className="text-sm font-bold">Key Nutrient Ratios</h2>
            <div className="grid grid-cols-1 gap-2">
              {ratios.map((r) => (
                <div
                  key={r.key}
                  className="surface-pill rounded-xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{r.label}</div>
                    <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                      {r.optimalLabel}
                    </div>
                  </div>
                  <div
                    className="text-sm font-mono font-bold shrink-0"
                    style={{
                      color:
                        r.status === "optimal"
                          ? "var(--status-ok)"
                          : r.status === "warn"
                          ? "var(--status-low)"
                          : "var(--muted)",
                    }}
                  >
                    {r.formatted}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Categorized Nutrient Rundown with Upper Limits */}
          {categoriesOrder.map((cat) => {
            const items = nutrientStatuses.filter((n) => n.category === cat);
            if (items.length === 0) return null;
            return (
              <section key={cat} className="bento-card p-4 space-y-3">
                <h2 className="text-sm font-bold">{CATEGORY_LABELS[cat]}</h2>
                <div className="space-y-3">
                  {items.map((n) => {
                    const color = statusColor(n.status);
                    const barPct = n.rdi > 0 ? Math.min(100, n.pct) : n.upperLimit ? Math.min(100, (n.amount / n.upperLimit) * 100) : 0;
                    return (
                      <div
                        key={n.key}
                        className="space-y-1 rounded-xl p-2 -mx-2"
                        style={
                          n.status === "ul_exceeded"
                            ? {
                                backgroundColor:
                                  "color-mix(in srgb, var(--status-ul) 12%, transparent)",
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium truncate">
                            {n.name}
                            {n.status === "ul_exceeded" && (
                              <span
                                className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: "var(--status-ul)",
                                  color: "#FFFFFF",
                                }}
                              >
                                OVER UL
                              </span>
                            )}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] shrink-0">
                            <strong>{Math.round(n.amount * 10) / 10}</strong>
                            {n.rdi > 0 ? ` / ${n.rdi}` : ""} {n.unit}{" "}
                            {n.rdi > 0 && (
                              <span style={{ color }} className="font-bold">
                                ({n.pct}%)
                              </span>
                            )}
                          </span>
                        </div>

                        <div
                          className="h-1.5 rounded-full overflow-hidden"
                          style={{ backgroundColor: "var(--surface)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${barPct}%`, backgroundColor: color }}
                          />
                        </div>

                        {n.upperLimit !== null && (
                          <div
                            className="text-[10px] font-mono flex justify-between"
                            style={{
                              color:
                                n.status === "ul_exceeded"
                                  ? "var(--status-ul)"
                                  : "var(--muted)",
                            }}
                          >
                            <span>
                              Upper Limit (UL): {n.upperLimit} {n.unit}
                            </span>
                            {n.status === "ul_exceeded" && (
                              <span>
                                +{Math.round((n.amount - n.upperLimit) * 10) / 10} {n.unit} above UL
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* SAVED MEALS TAB */}
      {tab === "saved" && (
        <div className="space-y-3">
          {savedMeals.length === 0 ? (
            <div className="bento-card p-5 text-center space-y-2">
              <div className="text-sm font-semibold">No saved meals yet</div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Saved custom recipes/combos will appear here for one-tap logging.
              </p>
            </div>
          ) : (
            savedMeals.map((m) => (
              <div key={m.id} className="bento-card p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold">{m.name}</div>
                  <div className="text-xs font-mono" style={{ color: "var(--muted)" }}>
                    {Math.round(m.totals.calories ?? 0)} kcal • P {Math.round(m.totals.protein ?? 0)}g
                  </div>
                </div>
                <button
                  onClick={async () => {
                    const groupId = await ensureGroupId();
                    await fetch("/api/saved-meals", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        type: "log",
                        savedMealId: m.id,
                        mealGroupId: groupId,
                        date,
                      }),
                    });
                    flash(`Logged ${m.name}`);
                    loadData(date);
                    setTab("meals");
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Log
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* ADD FOOD MODAL */}
      {showAddFood && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto bento-card p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Add Food</h2>
              <button
                onClick={() => {
                  setShowAddFood(false);
                  setSelectedFood(null);
                }}
                className="w-8 h-8 rounded-full surface-pill flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            {!selectedFood ? (
              <>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search foods or brands..."
                    className="flex-1 rounded-xl px-3 py-2 text-sm"
                  />
                  <button
                    onClick={searchExternal}
                    disabled={searching}
                    className="px-3 rounded-xl surface-pill text-xs font-semibold flex items-center gap-1"
                  >
                    <Search size={14} /> {searching ? "..." : "Web"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                  <button
                    onClick={() => {
                      setShowAddFood(false);
                      setShowBarcode(true);
                    }}
                    className="surface-pill rounded-xl py-2 flex items-center justify-center gap-1"
                  >
                    <Camera size={13} /> Barcode
                  </button>
                  <button
                    onClick={() => {
                      setShowAddFood(false);
                      setGeminiState({ open: true, mode: "ingredient", query: searchQuery });
                    }}
                    className="surface-pill rounded-xl py-2 flex items-center justify-center gap-1"
                  >
                    <Sparkles size={13} /> AI Add
                  </button>
                  <button
                    onClick={() => {
                      setShowAddFood(false);
                      setGeminiState({ open: true, mode: "meal" });
                    }}
                    className="surface-pill rounded-xl py-2 flex items-center justify-center gap-1"
                  >
                    <Sparkles size={13} /> Meal Photo
                  </button>
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {localResults.map((f) => (
                    <button
                      key={f.id || f.name}
                      onClick={() => {
                        setSelectedFood(f);
                        setGrams(String(f.servingSizeG || 100));
                      }}
                      className="w-full text-left p-2.5 rounded-xl surface-pill flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{f.name}</div>
                        <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {f.brand ? `${f.brand} • ` : ""}
                          {f.source.toUpperCase()}
                        </div>
                      </div>
                      <span className="font-mono shrink-0">
                        {Math.round(f.nutrientsPer100g.calories ?? 0)} kcal/100g
                      </span>
                    </button>
                  ))}

                  {externalResults.length > 0 && (
                    <div className="text-[11px] font-bold pt-2" style={{ color: "var(--muted)" }}>
                      Open Food Facts &amp; USDA Results
                    </div>
                  )}
                  {externalResults.map((f) => (
                    <button
                      key={f.externalId}
                      onClick={() => {
                        setSelectedFood(f);
                        setGrams(String(f.servingSizeG || 100));
                      }}
                      className="w-full text-left p-2.5 rounded-xl surface-pill flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{f.name}</div>
                        <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {f.brand ? `${f.brand} • ` : ""}
                          {f.source.toUpperCase()}
                        </div>
                      </div>
                      <span className="font-mono shrink-0">
                        {Math.round(f.nutrientsPer100g.calories ?? 0)} kcal
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <form onSubmit={logSelectedFood} className="space-y-3">
                <div className="p-3 rounded-xl surface-pill space-y-1">
                  <div className="text-sm font-bold">{selectedFood.name}</div>
                  <div className="text-[11px] font-mono" style={{ color: "var(--muted)" }}>
                    Per 100g: {Math.round(selectedFood.nutrientsPer100g.calories ?? 0)} kcal • P{" "}
                    {selectedFood.nutrientsPer100g.protein ?? 0}g • C{" "}
                    {selectedFood.nutrientsPer100g.carbs ?? 0}g • F{" "}
                    {selectedFood.nutrientsPer100g.fat ?? 0}g
                  </div>
                </div>

                {mealGroups.length > 1 && (
                  <label className="block space-y-1 text-xs">
                    <span style={{ color: "var(--muted)" }}>Meal Group</span>
                    <select
                      value={activeGroupId}
                      onChange={(e) => setActiveGroupId(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-sm"
                    >
                      {mealGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block space-y-1 text-xs">
                  <span style={{ color: "var(--muted)" }}>Amount (grams / ml)</span>
                  <input
                    type="number"
                    step="1"
                    value={grams}
                    onChange={(e) => setGrams(e.target.value)}
                    autoFocus
                    required
                    className="w-full rounded-xl px-3 py-2.5 text-base font-mono"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedFood(null)}
                    className="py-2.5 rounded-xl surface-pill text-xs font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="py-2.5 rounded-xl text-xs font-bold"
                    style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                  >
                    Log Food
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showBarcode && (
        <BarcodeScannerModal
          onClose={() => setShowBarcode(false)}
          onDetected={handleBarcodeDetected}
        />
      )}

      {geminiState.open && (
        <GeminiFoodModal
          initialMode={geminiState.mode}
          initialQuery={geminiState.query}
          initialBarcode={geminiState.barcode}
          mealGroupId={activeGroupId}
          date={date}
          onClose={() => setGeminiState({ open: false, mode: "ingredient" })}
          onSaved={() => {
            flash("Saved Gemini estimate!");
            loadData(date);
          }}
        />
      )}
    </AppShell>
  );
}

export default function FoodPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-center">Loading nutrition...</div>}>
      <FoodPageInner />
    </Suspense>
  );
}
