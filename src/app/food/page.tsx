"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronDown,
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
import { ModernSelect } from "@/components/ModernSelect";
import { Toast } from "@/components/Toast";
import {
  CATEGORY_LABELS,
  NUTRIENT_CATALOG,
  type NutrientCategory,
  type NutrientRatioResult,
  UL_CONTEXT_NOTES,
  defaultSupplementLogStep,
  formatDisplayDate,
  normalizeSearchText,
  roundNutrient,
  shiftIsoDate,
  sumNutrients,
  todayIsoDate,
} from "@/lib/nutrients";

interface FoodEntry {
  id: string;
  customName: string;
  foodItemId?: string | null;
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
  ulExcess?: number;
  isCustom?: boolean;
  nutrients?: Record<string, number>;
}

interface QuickLogRow {
  id: string;
  nutrientKey: string;
  label: string;
  amount: number;
  unit: string;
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

const CATALOG_BY_KEY = new Map(NUTRIENT_CATALOG.map((c) => [c.key, c]));

function FoodPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "rdi" ? "rdi" : "meals";
  const [tab, setTab] = useState<"meals" | "rdi" | "saved">(initialTab);
  const [date, setDate] = useState(todayIsoDate());
  const [mealGroups, setMealGroups] = useState<MealGroup[]>([]);
  const [nutrientStatuses, setNutrientStatuses] = useState<NutrientStatusItem[]>([]);
  const [ratios, setRatios] = useState<NutrientRatioResult[]>([]);
  const [quickLogs, setQuickLogs] = useState<QuickLogRow[]>([]);
  const [hydration, setHydration] = useState({ loggedWaterMl: 0, foodWaterMl: 0, totalWaterMl: 0 });
  const [savedMeals, setSavedMeals] = useState<Array<{ id: string; name: string; totals: Record<string, number> }>>([]);
  const [newGroupName, setNewGroupName] = useState("");
  const [activeGroupId, setActiveGroupId] = useState<string>("");
  const [openMealGroupId, setOpenMealGroupId] = useState<string | null>(null);
  const [mealNutrientFilter, setMealNutrientFilter] = useState<"present" | "all">("present");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [addedInModalCount, setAddedInModalCount] = useState(0);

  // Inline entry editing
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingGrams, setEditingGrams] = useState("");

  // Add food modal state
  const [showAddFood, setShowAddFood] = useState(searchParams.get("quick") === "1");
  const [addFoodMode, setAddFoodMode] = useState<"search" | "custom">("search");
  const [searchQuery, setSearchQuery] = useState("");
  const [localResults, setLocalResults] = useState<SearchFood[]>([]);
  const [externalResults, setExternalResults] = useState<SearchFood[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchedExternal, setSearchedExternal] = useState(false);
  const [selectedFood, setSelectedFood] = useState<SearchFood | null>(null);
  const [grams, setGrams] = useState("100");

  // Manual Custom Food form
  const [cfName, setCfName] = useState("");
  const [cfFinnishName, setCfFinnishName] = useState("");
  const [cfBrand, setCfBrand] = useState("");
  const [cfServing, setCfServing] = useState("100");
  const [cfKcal, setCfKcal] = useState("");
  const [cfProtein, setCfProtein] = useState("");
  const [cfCarbs, setCfCarbs] = useState("");
  const [cfFat, setCfFat] = useState("");
  const [cfBarcode, setCfBarcode] = useState("");
  const [cfExtras, setCfExtras] = useState<Record<string, string>>({});
  const [cfNutrientFilter, setCfNutrientFilter] = useState("");
  const [cfOpenCats, setCfOpenCats] = useState<Record<string, boolean>>({ macro: true });

  // Create Saved Meal modal
  const [showNewSavedMeal, setShowNewSavedMeal] = useState(false);
  const [smName, setSmName] = useState("");
  const [smSearch, setSmSearch] = useState("");
  const [smItems, setSmItems] = useState<Array<{ foodItemId: string; name: string; grams: number }>>([]);
  const [allLocalFoods, setAllLocalFoods] = useState<SearchFood[]>([]);

  // Toast with optional Undo
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void }>({ message: "" });

  // Barcode & Gemini modals
  const [showBarcode, setShowBarcode] = useState(searchParams.get("barcode") === "1");
  const [barcodeTarget, setBarcodeTarget] = useState<"lookup" | "custom">("lookup");
  const [geminiState, setGeminiState] = useState<{
    open: boolean;
    mode: "ingredient" | "label" | "meal";
    query?: string;
    barcode?: string;
  }>({
    open: searchParams.get("ai") === "label",
    mode: searchParams.get("ai") === "label" ? "label" : "ingredient",
  });

  const loadData = useCallback(async (targetDate: string) => {
    const dashRes = await fetch(`/api/dashboard?date=${targetDate}&scope=nutrition`);
    if (dashRes.ok) {
      const d = await dashRes.json();
      setMealGroups(d.mealGroups || []);
      setNutrientStatuses(d.nutrientStatuses || []);
      setRatios(d.ratios || []);
      setQuickLogs(d.quickLogs || []);
      if (d.hydration) setHydration(d.hydration);
      setActiveGroupId((prev) => prev || d.mealGroups?.[0]?.id || "");
    }
  }, []);

  const loadSavedMeals = useCallback(async () => {
    const savedRes = await fetch("/api/saved-meals");
    if (savedRes.ok) {
      const s = await savedRes.json();
      setSavedMeals(s.savedMeals || []);
    }
  }, []);

  useEffect(() => {
    loadData(date);
  }, [date, loadData]);

  useEffect(() => {
    loadSavedMeals();
  }, [loadSavedMeals]);

  useEffect(() => {
    if (
      searchParams.get("quick") ||
      searchParams.get("barcode") ||
      searchParams.get("ai")
    ) {
      router.replace(initialTab === "rdi" ? "/food?tab=rdi" : "/food", { scroll: false });
    }
  }, [searchParams, router, initialTab]);

  useEffect(() => {
    if (!showAddFood) return;
    setSearchedExternal(false);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/foods?q=${encodeURIComponent(searchQuery)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => setLocalResults(d.local || []))
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showAddFood, searchQuery]);

  useEffect(() => {
    if (!showNewSavedMeal) return;
    fetch("/api/foods")
      .then((r) => r.json())
      .then((d) => setAllLocalFoods(d.local || []))
      .catch(() => {});
  }, [showNewSavedMeal]);

  function flash(message: string, onUndo?: () => void) {
    setToast({ message, onUndo });
    setTimeout(() => {
      setToast((curr) => (curr.message === message ? { message: "" } : curr));
    }, onUndo ? 5000 : 2800);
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

  async function reorderGroup(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= mealGroups.length) return;
    const ordered = [...mealGroups];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(nextIdx, 0, moved);
    setMealGroups(ordered);
    await fetch("/api/meals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "reorder_groups",
        orderedIds: ordered.map((g) => g.id),
      }),
    });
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

  async function deleteGroup(id: string, name: string) {
    if (!window.confirm(`Delete meal group "${name}" and its entries?`)) return;
    await fetch(`/api/meals?type=group&id=${id}`, { method: "DELETE" });
    if (activeGroupId === id) setActiveGroupId("");
    if (openMealGroupId === id) setOpenMealGroupId(null);
    loadData(date);
  }

  async function updateEntryGrams(entryId: string) {
    const g = Number(editingGrams);
    if (!Number.isFinite(g) || g <= 0) {
      setEditingEntryId(null);
      return;
    }
    await fetch("/api/meals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "update_entry", id: entryId, grams: g }),
    });
    setEditingEntryId(null);
    flash(`Updated to ${g}g`);
    loadData(date);
  }

  async function deleteEntry(groupId: string, entry: FoodEntry) {
    const per100: Record<string, number> = {};
    if (entry.grams > 0) {
      for (const [k, v] of Object.entries(entry.nutrients)) {
        per100[k] = (v / entry.grams) * 100;
      }
    }
    await fetch(`/api/meals?type=entry&id=${entry.id}`, { method: "DELETE" });
    loadData(date);
    flash(`Deleted ${entry.customName}`, async () => {
      await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "log_food",
          mealGroupId: groupId,
          date,
          foodItemId: entry.foodItemId || undefined,
          customName: entry.customName,
          grams: entry.grams,
          nutrientsPer100g: per100,
        }),
      });
      setToast({ message: "" });
      loadData(date);
    });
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
    setSearchedExternal(true);
    try {
      const res = await fetch(`/api/foods?q=${encodeURIComponent(searchQuery)}&external=true`);
      const json = await res.json();
      setLocalResults(json.local || []);
      setExternalResults(json.external || []);
    } finally {
      setSearching(false);
    }
  }

  async function logSelectedFood() {
    if (!selectedFood) return;
    const g = Number(grams);
    if (!Number.isFinite(g) || g <= 0) return;

    const groupId = await ensureGroupId();
    let foodItemId = selectedFood.id;

    if (!foodItemId) {
      const saveRes = await fetch("/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selectedFood.name,
          brand: selectedFood.brand,
          barcode: selectedFood.barcode,
          source:
            selectedFood.source === "off" ||
            selectedFood.source === "nordic" ||
            selectedFood.source === "skaupat" ||
            selectedFood.source === "usda"
              ? selectedFood.source
              : "custom",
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

    const loggedName = selectedFood.name;
    setAddedInModalCount((c) => c + 1);
    setSelectedFood(null);
    setSearchQuery("");
    flash(`Added ${g}g ${loggedName}`);
    loadData(date);
  }

  async function saveCustomFood(e: React.FormEvent) {
    e.preventDefault();
    if (!cfName.trim()) return;
    const nutrientsPer100g: Record<string, number> = {
      calories: Number(cfKcal) || 0,
      protein: Number(cfProtein) || 0,
      carbs: Number(cfCarbs) || 0,
      fat: Number(cfFat) || 0,
    };
    for (const [key, raw] of Object.entries(cfExtras)) {
      const trimmed = raw.trim().replace(",", ".");
      if (!trimmed) continue;
      const n = Number(trimmed);
      if (Number.isFinite(n) && n > 0) {
        nutrientsPer100g[key] = n;
      }
    }

    const bilingualName = cfFinnishName.trim()
      ? `${cfName.trim()} / ${cfFinnishName.trim()}`
      : cfName.trim();

    const res = await fetch("/api/foods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: bilingualName,
        brand: cfBrand.trim() || undefined,
        barcode: cfBarcode.trim() || undefined,
        source: "custom",
        servingSizeG: Number(cfServing) || 100,
        servingLabel: `${Number(cfServing) || 100}g`,
        nutrientsPer100g,
      }),
    });
    if (!res.ok) {
      flash("Failed to save custom food. Check values.");
      return;
    }
    const json = await res.json();
    if (json?.food) {
      setSelectedFood(json.food);
      setGrams(String(json.food.servingSizeG || 100));
      setAddFoodMode("search");
      setCfName("");
      setCfFinnishName("");
      setCfBrand("");
      setCfBarcode("");
      setCfServing("100");
      setCfKcal("");
      setCfProtein("");
      setCfCarbs("");
      setCfFat("");
      setCfExtras({});
      setCfNutrientFilter("");
      setCfOpenCats({ macro: true });
      flash(
        json.alreadyExisted
          ? "Barcode already exists — opened existing food."
          : "Custom food saved — set grams to log."
      );
    }
  }

  async function createSavedMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!smName.trim() || smItems.length === 0) return;
    await fetch("/api/saved-meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: smName.trim(),
        items: smItems.map((it) => ({ foodItemId: it.foodItemId, grams: it.grams })),
      }),
    });
    setSmName("");
    setSmItems([]);
    setShowNewSavedMeal(false);
    flash("Saved meal created.");
    loadSavedMeals();
  }

  async function handleBarcodeDetected(barcode: string) {
    setShowBarcode(false);
    if (barcodeTarget === "custom") {
      setBarcodeTarget("lookup");
      setCfBarcode(barcode);
      flash(`Scanned barcode ${barcode}`);
      return;
    }
    flash(`Looking up barcode ${barcode}...`);
    try {
      const res = await fetch(`/api/foods/barcode/${encodeURIComponent(barcode)}`);
      const json = await res.json();
      if (json.found && json.food) {
        setSelectedFood(json.food);
        setGrams(String(json.food.servingSizeG || 100));
        setShowAddFood(true);
        if (json.food.hasEmptyNutriments) {
          flash("Product found, but label data is empty — try AI Label Photo.");
        } else {
          setToast({ message: "" });
        }
      } else if (res.status === 429 || json.rateLimited) {
        flash(json.message || "Food database temporarily busy — try again in a few seconds.");
      } else if (res.status === 503 || json.upstreamError) {
        flash(json.message || "Food database temporarily unreachable — try again or use AI Label Photo.");
      } else {
        setGeminiState({ open: true, mode: "ingredient", query: "", barcode });
        flash("Barcode not found — try Gemini lookup or Label Photo.");
      }
    } catch {
      flash("Network error while looking up barcode. Please try again.");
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

  const liveFactor = (Number(grams) || 0) / 100;
  const openMeal = openMealGroupId
    ? mealGroups.find((g) => g.id === openMealGroupId) ?? null
    : null;
  const openMealIndex = openMeal
    ? mealGroups.findIndex((g) => g.id === openMeal.id)
    : -1;
  const targetByKey = new Map(nutrientStatuses.map((n) => [n.key, n]));
  const mealGroupOptions = mealGroups.map((g) => ({
    value: g.id,
    label: g.name,
    sublabel: `${g.entries.length} ${g.entries.length === 1 ? "item" : "items"} • ${Math.round(
      g.entries.reduce((s, e) => s + (e.nutrients.calories ?? 0), 0)
    )} kcal`,
  }));
  const activeMealName =
    mealGroups.find((g) => g.id === (activeGroupId || mealGroups[0]?.id))?.name ||
    "Meal";

  return (
    <AppShell
      title="Nutrition"
      subtitle={formatDisplayDate(date)}
      hideBottomNav={
        showAddFood ||
        Boolean(openMealGroupId) ||
        showNewSavedMeal ||
        showBarcode ||
        geminiState.open
      }
      onQuickAdd={() => {
        setAddFoodMode("search");
        setAddedInModalCount(0);
        setShowAddFood(true);
      }}
      onQuickActionDone={() => loadData(date)}
      rightSlot={
        <div className="flex items-center surface-pill rounded-full">
          <button
            onClick={() => setDate(shiftIsoDate(date, -1))}
            className="w-10 h-10 flex items-center justify-center"
            aria-label="Previous day"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => setDate(shiftIsoDate(date, 1))}
            disabled={date === todayIsoDate()}
            className="w-10 h-10 flex items-center justify-center disabled:opacity-30"
            aria-label="Next day"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      }
    >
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
            className="min-h-[38px] rounded-xl transition-colors"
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
              onClick={() => {
                setAddFoodMode("search");
                setAddedInModalCount(0);
                setShowAddFood(true);
              }}
              className="bento-card min-h-[58px] py-2 flex flex-col items-center justify-center gap-1"
            >
              <Plus size={16} /> Add Food
            </button>
            <button
              onClick={() => {
                setBarcodeTarget("lookup");
                setShowBarcode(true);
              }}
              className="bento-card min-h-[58px] py-2 flex flex-col items-center justify-center gap-1"
            >
              <Camera size={16} /> Barcode
            </button>
            <button
              onClick={() => setGeminiState({ open: true, mode: "label" })}
              className="bento-card min-h-[58px] py-2 flex flex-col items-center justify-center gap-1"
            >
              <Sparkles size={16} /> AI Label
            </button>
            <button
              onClick={copyYesterday}
              className="bento-card min-h-[58px] py-2 flex flex-col items-center justify-center gap-1"
            >
              <Copy size={16} /> Copy Prev
            </button>
          </div>

          {mealGroups.length === 0 && (
            <div className="bento-card p-5 text-center space-y-2">
              <div className="text-sm font-semibold">No meal groups for {formatDisplayDate(date)}</div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Tap <strong>Add Food</strong> to get started right away, or create named meal groups below (e.g. Breakfast, Dinner).
              </p>
            </div>
          )}

          {mealGroups.map((group) => {
            const groupKcal = Math.round(
              group.entries.reduce((s, e) => s + (e.nutrients.calories ?? 0), 0)
            );
            const groupP = Math.round(
              group.entries.reduce((s, e) => s + (e.nutrients.protein ?? 0), 0)
            );
            const groupC = Math.round(
              group.entries.reduce((s, e) => s + (e.nutrients.carbs ?? 0), 0)
            );
            const groupF = Math.round(
              group.entries.reduce((s, e) => s + (e.nutrients.fat ?? 0), 0)
            );
            return (
              <div
                key={group.id}
                className="bento-card p-3.5 flex items-center justify-between gap-2.5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveGroupId(group.id);
                    setOpenMealGroupId(group.id);
                  }}
                  className="min-w-0 flex-1 text-left space-y-1 active:opacity-80"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-sm font-bold truncate">{group.name}</h2>
                    <span
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full surface-pill shrink-0 tabular-nums"
                      style={{ color: "var(--muted)" }}
                    >
                      {group.entries.length === 0
                        ? "Empty"
                        : `${group.entries.length} ${group.entries.length === 1 ? "item" : "items"}`}
                    </span>
                  </div>
                  <div className="text-xs tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold">{groupKcal} kcal</span>
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                      P {groupP}g • C {groupC}g • F {groupF}g
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroupId(group.id);
                      setAddFoodMode("search");
                      setSelectedFood(null);
                      setAddedInModalCount(0);
                      setShowAddFood(true);
                    }}
                    className="px-3 min-h-[36px] rounded-xl text-[11px] font-bold"
                    style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                  >
                    + Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroupId(group.id);
                      setOpenMealGroupId(group.id);
                    }}
                    aria-label={`Open ${group.name} details`}
                    className="w-9 h-9 rounded-xl surface-pill flex items-center justify-center"
                    style={{ color: "var(--muted)" }}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            );
          })}

          {/* Create Flexible Meal Group */}
          <form onSubmit={createGroup} className="flex gap-2">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="New meal group (e.g., Breakfast, Post-Workout)..."
              className="flex-1 min-h-[42px] rounded-xl px-3.5 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 min-h-[42px] rounded-xl text-xs font-bold shrink-0"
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
          <div className="text-[11px] px-1" style={{ color: "var(--muted)" }}>
            Recommended Daily Intake (NNR 2023) &amp; Upper Limits
          </div>
          {/* Status Legend (all 4 bands clearly documented) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] px-1">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-ok)" }} />
              Met (≥100%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-mid)" }} />
              Approaching (75–99%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-low)" }} />
              Low (&lt;75%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--status-ul)" }} />
              Over Upper Limit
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
                    className="text-sm tabular-nums font-bold shrink-0"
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
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">{CATEGORY_LABELS[cat]}</h2>
                  {cat === "custom" && (
                    <Link
                      href="/settings"
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--muted)" }}
                    >
                      Manage in Settings
                    </Link>
                  )}
                </div>
                <div className="space-y-3">
                  {items.map((n) => {
                    const color = statusColor(n.status);
                    const barPct =
                      n.rdi > 0
                        ? Math.min(100, n.pct)
                        : n.upperLimit
                        ? Math.min(100, (n.amount / n.upperLimit) * 100)
                        : n.amount > 0
                        ? 100
                        : 0;
                    const note = UL_CONTEXT_NOTES[n.key];
                    const step = cat === "custom" ? defaultSupplementLogStep(n.unit, n.rdi) : 0;
                    const latestQuickForKey =
                      cat === "custom"
                        ? quickLogs.find((q) => q.nutrientKey === n.key)
                        : undefined;
                    const contribEntries =
                      cat === "custom"
                        ? Object.entries(n.nutrients || {}).filter(([, v]) => v > 0)
                        : [];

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
                        <div className="flex items-center justify-between gap-2 text-xs">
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
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="tabular-nums text-[11px]">
                              <strong>{Math.round(n.amount * 10) / 10}</strong>
                              {n.rdi > 0 ? ` / ${n.rdi}` : ""} {n.unit}{" "}
                              {n.rdi > 0 && (
                                <span style={{ color }} className="font-bold">
                                  ({n.pct}%)
                                </span>
                              )}
                            </span>
                            {cat === "custom" && (
                              <div className="flex items-center gap-1">
                                {latestQuickForKey && (
                                  <button
                                    type="button"
                                    aria-label={`Remove last ${n.name} log`}
                                    onClick={async () => {
                                      await fetch(`/api/quick-logs?id=${latestQuickForKey.id}`, {
                                        method: "DELETE",
                                      });
                                      flash(`Removed ${latestQuickForKey.amount} ${latestQuickForKey.unit} ${n.name}`);
                                      loadData(date);
                                    }}
                                    className="w-7 h-7 rounded-lg surface-pill text-xs font-bold flex items-center justify-center"
                                    style={{ color: "var(--muted)" }}
                                  >
                                    −
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Log ${step} ${n.unit} ${n.name}`}
                                  onClick={async () => {
                                    const res = await fetch("/api/quick-logs", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({
                                        date,
                                        nutrientKey: n.key,
                                        label: n.name,
                                        amount: step,
                                        unit: n.unit,
                                      }),
                                    });
                                    const json = res.ok ? await res.json() : null;
                                    const createdId: string | undefined = json?.log?.id;
                                    flash(
                                      `Added +${step} ${n.unit} ${n.name}`,
                                      createdId
                                        ? async () => {
                                            await fetch(`/api/quick-logs?id=${createdId}`, {
                                              method: "DELETE",
                                            });
                                            setToast({ message: "" });
                                            loadData(date);
                                          }
                                        : undefined
                                    );
                                    loadData(date);
                                  }}
                                  className="px-2 h-7 rounded-lg text-[10px] font-bold"
                                  style={{
                                    backgroundColor: "var(--primary)",
                                    color: "var(--on-primary)",
                                  }}
                                >
                                  +{step}
                                </button>
                              </div>
                            )}
                          </div>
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

                        {contribEntries.length > 0 && (
                          <div className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                            Adds per 1 {n.unit}:{" "}
                            {contribEntries
                              .map(([k, v]) => {
                                const def = CATALOG_BY_KEY.get(k);
                                return `${def?.name || k} +${v} ${def?.unit || ""}`;
                              })
                              .join(" • ")}
                          </div>
                        )}

                        {n.key === "water" && (hydration.loggedWaterMl > 0 || hydration.foodWaterMl > 0) && (
                          <div className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                            {hydration.loggedWaterMl} ml logged water + {hydration.foodWaterMl} ml from foods/drinks
                          </div>
                        )}

                        {n.upperLimit !== null && (
                          <div
                            className="text-[10px] tabular-nums flex justify-between"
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
                                +{n.ulExcess ?? Math.round((n.amount - n.upperLimit) * 10) / 10} {n.unit} above UL
                              </span>
                            )}
                          </div>
                        )}

                        {note && (
                          <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                            {note}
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
          <div className="flex items-center justify-between gap-2">
            {mealGroups.length > 0 ? (
              <div className="flex items-center gap-2 text-xs min-w-0 flex-1">
                <span className="shrink-0" style={{ color: "var(--muted)" }}>
                  Log into:
                </span>
                <ModernSelect
                  value={activeGroupId || mealGroups[0].id}
                  onChange={setActiveGroupId}
                  options={mealGroupOptions}
                  title="Select Meal Group"
                  className="flex-1 min-w-0"
                />
              </div>
            ) : (
              <div />
            )}
            <button
              onClick={() => setShowNewSavedMeal(true)}
              className="px-3.5 min-h-[40px] rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              <Plus size={14} /> Create Saved Meal
            </button>
          </div>
          {savedMeals.length === 0 ? (
            <div className="bento-card p-5 text-center space-y-2">
              <div className="text-sm font-semibold">No saved meals yet</div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Combine frequent ingredients into a reusable meal for 1-tap logging.
              </p>
            </div>
          ) : (
            savedMeals.map((m) => (
              <div key={m.id} className="bento-card p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{m.name}</div>
                  <div className="text-xs tabular-nums" style={{ color: "var(--muted)" }}>
                    {Math.round(m.totals.calories ?? 0)} kcal • P {Math.round(m.totals.protein ?? 0)}g
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={async () => {
                      await fetch(`/api/saved-meals?id=${m.id}`, { method: "DELETE" });
                      loadSavedMeals();
                    }}
                    aria-label="Delete saved meal"
                    className="w-9 h-9 rounded-xl surface-pill flex items-center justify-center"
                    style={{ color: "var(--muted)" }}
                  >
                    <Trash2 size={14} />
                  </button>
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
                    className="px-4 min-h-[38px] rounded-xl text-xs font-bold"
                    style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                  >
                    Log
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MEAL DETAIL MODAL (Foods + Meal Nutrient Breakdown) */}
      {openMeal && (() => {
        const mealTotals = sumNutrients(openMeal.entries.map((e) => e.nutrients));
        const mealKcal = Math.round(mealTotals.calories ?? 0);
        const mealP = Math.round(mealTotals.protein ?? 0);
        const mealC = Math.round(mealTotals.carbs ?? 0);
        const mealF = Math.round(mealTotals.fat ?? 0);

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3"
            onClick={() => setOpenMealGroupId(null)}
          >
            <div
              className="w-full max-w-md max-h-[90dvh] flex flex-col bento-card p-4 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 shrink-0">
                {renamingId === openMeal.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      renameGroup(openMeal.id);
                    }}
                    className="flex items-center gap-1.5 flex-1 min-w-0"
                  >
                    <input
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      autoFocus
                      className="flex-1 min-w-0 min-h-[38px] rounded-xl px-2.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 min-h-[38px] rounded-xl text-xs font-bold"
                      style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold truncate">{openMeal.name}</h2>
                    <div className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                      {formatDisplayDate(date)} • {openMeal.entries.length}{" "}
                      {openMeal.entries.length === 1 ? "food" : "foods"}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1 shrink-0">
                  {mealGroups.length > 1 && openMealIndex >= 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => reorderGroup(openMealIndex, -1)}
                        disabled={openMealIndex === 0}
                        aria-label="Move meal up"
                        className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center disabled:opacity-30"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => reorderGroup(openMealIndex, 1)}
                        disabled={openMealIndex === mealGroups.length - 1}
                        aria-label="Move meal down"
                        className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center disabled:opacity-30"
                      >
                        <ArrowDown size={13} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(openMeal.id);
                      setRenameText(openMeal.name);
                    }}
                    aria-label="Rename meal"
                    className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteGroup(openMeal.id, openMeal.name)}
                    aria-label="Delete meal"
                    className="w-8 h-8 rounded-lg surface-pill flex items-center justify-center"
                  >
                    <Trash2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenMealGroupId(null)}
                    aria-label="Close meal details"
                    className="w-8 h-8 rounded-full surface-pill flex items-center justify-center"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Scrollable body */}
              <div className="flex-1 overflow-y-auto space-y-3.5 pr-0.5">
                {/* Macro summary */}
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {[
                    ["Calories", `${mealKcal}`, "kcal"],
                    ["Protein", `${mealP}`, "g"],
                    ["Carbs", `${mealC}`, "g"],
                    ["Fat", `${mealF}`, "g"],
                  ].map(([label, val, unit]) => (
                    <div key={label} className="surface-pill rounded-xl py-2 px-1">
                      <div className="text-[10px]" style={{ color: "var(--muted)" }}>
                        {label}
                      </div>
                      <div className="text-sm font-bold tabular-nums">
                        {val}
                        <span className="text-[10px] font-normal ml-0.5" style={{ color: "var(--muted)" }}>
                          {unit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveGroupId(openMeal.id);
                    setAddFoodMode("search");
                    setSelectedFood(null);
                    setAddedInModalCount(0);
                    setShowAddFood(true);
                  }}
                  className="w-full min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  <Plus size={14} /> Add Food to {openMeal.name}
                </button>

                {/* Foods in Meal */}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold">Foods in This Meal</div>
                  {openMeal.entries.length === 0 ? (
                    <div className="surface-pill rounded-xl p-4 text-center text-xs" style={{ color: "var(--muted)" }}>
                      No foods logged in {openMeal.name} yet.
                    </div>
                  ) : (
                    <div className="surface-pill rounded-xl px-3 divide-y" style={{ borderColor: "var(--border)" }}>
                      {openMeal.entries.map((entry) => (
                        <div
                          key={entry.id}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          style={{ borderColor: "var(--border)" }}
                        >
                          {editingEntryId === entry.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                updateEntryGrams(entry.id);
                              }}
                              className="flex items-center gap-1.5 flex-1 min-w-0"
                            >
                              <span className="font-semibold truncate flex-1 min-w-0">
                                {entry.customName}
                              </span>
                              <input
                                type="number"
                                step="1"
                                value={editingGrams}
                                onChange={(e) => setEditingGrams(e.target.value)}
                                autoFocus
                                aria-label="Edit grams"
                                className="w-16 min-h-[36px] rounded-lg px-2 text-center tabular-nums shrink-0"
                              />
                              <span className="text-[11px] shrink-0" style={{ color: "var(--muted)" }}>
                                g
                              </span>
                              <button
                                type="submit"
                                className="px-2.5 min-h-[36px] rounded-lg text-xs font-bold shrink-0"
                                style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEntryId(null)}
                                className="w-8 min-h-[36px] rounded-lg surface-pill flex items-center justify-center shrink-0"
                                aria-label="Cancel edit"
                              >
                                <X size={13} />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEntryId(entry.id);
                                  setEditingGrams(String(entry.grams));
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="font-semibold truncate">{entry.customName}</div>
                                <div className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                                  <span className="underline decoration-dotted">{entry.grams}g</span> • P{" "}
                                  {Math.round(entry.nutrients.protein ?? 0)}g • C{" "}
                                  {Math.round(entry.nutrients.carbs ?? 0)}g • F{" "}
                                  {Math.round(entry.nutrients.fat ?? 0)}g
                                </div>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="tabular-nums font-semibold pr-1">
                                  {Math.round(entry.nutrients.calories ?? 0)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingEntryId(entry.id);
                                    setEditingGrams(String(entry.grams));
                                  }}
                                  aria-label="Edit grams"
                                  className="w-8 h-8 rounded-lg flex items-center justify-center border"
                                  style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteEntry(openMeal.id, entry)}
                                  aria-label="Delete entry"
                                  className="w-8 h-8 rounded-lg flex items-center justify-center border"
                                  style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Meal Nutrients */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Meal Nutrients</span>
                    <div className="flex p-0.5 rounded-lg surface-pill text-[10px] font-semibold">
                      {(
                        [
                          ["present", "Present"],
                          ["all", "All"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setMealNutrientFilter(mode)}
                          className="px-2.5 py-1 rounded-md transition-colors"
                          style={
                            mealNutrientFilter === mode
                              ? { backgroundColor: "var(--primary)", color: "var(--on-primary)" }
                              : { color: "var(--muted)" }
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {categoriesOrder.map((cat) => {
                    const items = NUTRIENT_CATALOG.filter((n) => {
                      if (n.category !== cat) return false;
                      const amt = mealTotals[n.key] ?? 0;
                      return mealNutrientFilter === "all" || amt > 0;
                    });
                    if (items.length === 0) return null;

                    return (
                      <div key={cat} className="surface-pill rounded-xl p-3 space-y-2">
                        <div className="text-[11px] font-bold" style={{ color: "var(--muted)" }}>
                          {CATEGORY_LABELS[cat]}
                        </div>
                        <div className="space-y-2">
                          {items.map((n) => {
                            const amount = roundNutrient(mealTotals[n.key] ?? 0);
                            const target = targetByKey.get(n.key);
                            const rdi = target?.rdi ?? n.rdi;
                            const pct = rdi > 0 ? Math.round((amount / rdi) * 100) : 0;
                            return (
                              <div key={n.key} className="space-y-1">
                                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                                  <span className="truncate font-medium">{n.name}</span>
                                  <span className="tabular-nums shrink-0">
                                    <strong>{amount}</strong> {n.unit}
                                    {rdi > 0 && (
                                      <span className="ml-1" style={{ color: "var(--muted)" }}>
                                        ({pct}% RDI)
                                      </span>
                                    )}
                                  </span>
                                </div>
                                {rdi > 0 && (
                                  <div
                                    className="h-1 rounded-full overflow-hidden"
                                    style={{ backgroundColor: "var(--card)" }}
                                  >
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${Math.min(100, pct)}%`,
                                        backgroundColor: "var(--primary)",
                                        opacity: amount > 0 ? 0.85 : 0.15,
                                      }}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ADD FOOD MODAL */}
      {showAddFood && (
        <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/75 p-3">
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto bento-card p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                {addFoodMode === "custom" ? "Create Custom Food" : "Add Food"}
              </h2>
              <button
                onClick={() => {
                  setShowAddFood(false);
                  setSelectedFood(null);
                  setAddFoodMode("search");
                  setAddedInModalCount(0);
                }}
                aria-label="Close add food modal"
                className="w-9 h-9 rounded-full surface-pill flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            {addFoodMode === "custom" ? (
              (() => {
                const coreKeys = new Set(["calories", "protein", "carbs", "fat"]);
                const catOrder: NutrientCategory[] = [
                  "macro",
                  "fat",
                  "vitamin",
                  "mineral",
                  "amino",
                  "other",
                  "custom",
                ];
                const seenKeys = new Set<string>();
                const extraDefs: Array<{
                  key: string;
                  name: string;
                  category: NutrientCategory;
                  unit: string;
                }> = [];

                for (const def of NUTRIENT_CATALOG) {
                  if (coreKeys.has(def.key)) continue;
                  seenKeys.add(def.key);
                  extraDefs.push({
                    key: def.key,
                    name: def.name,
                    category: def.category,
                    unit: def.unit,
                  });
                }
                for (const ns of nutrientStatuses) {
                  if (coreKeys.has(ns.key) || seenKeys.has(ns.key)) continue;
                  seenKeys.add(ns.key);
                  extraDefs.push({
                    key: ns.key,
                    name: ns.name,
                    category: ns.category,
                    unit: ns.unit,
                  });
                }

                const filterNorm = normalizeSearchText(cfNutrientFilter);
                const labelForCat = (cat: NutrientCategory) =>
                  cat === "macro" ? "Fiber & Sugars" : CATEGORY_LABELS[cat];

                const matchesFilter = (def: (typeof extraDefs)[number]) => {
                  if (!filterNorm) return true;
                  const hay = normalizeSearchText(
                    `${def.name} ${def.key} ${labelForCat(def.category)}${
                      def.key === "sodium" ? " salt suola" : ""
                    }`
                  );
                  return hay.includes(filterNorm);
                };

                const filledExtrasCount = Object.values(cfExtras).filter((raw) => {
                  const n = Number(raw.trim().replace(",", "."));
                  return raw.trim() !== "" && Number.isFinite(n) && n > 0;
                }).length;

                const grouped = catOrder
                  .map((cat) => {
                    const items = extraDefs.filter((d) => d.category === cat && matchesFilter(d));
                    const filledInCat = items.filter((d) => {
                      const raw = cfExtras[d.key] || "";
                      const n = Number(raw.trim().replace(",", "."));
                      return raw.trim() !== "" && Number.isFinite(n) && n > 0;
                    }).length;
                    return { cat, label: labelForCat(cat), items, filledInCat };
                  })
                  .filter((g) => g.items.length > 0);

                const allExpanded =
                  grouped.length > 0 && grouped.every((g) => Boolean(cfOpenCats[g.cat]));

                return (
                  <form onSubmit={saveCustomFood} className="space-y-3 text-xs">
                    <label className="block space-y-1">
                      <span style={{ color: "var(--muted)" }}>Food / Product Name (English)</span>
                      <input
                        required
                        value={cfName}
                        onChange={(e) => setCfName(e.target.value)}
                        placeholder="e.g., Protein Bar"
                        className="w-full min-h-[40px] rounded-xl px-3 text-sm"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span style={{ color: "var(--muted)" }}>Finnish Name (optional)</span>
                      <input
                        value={cfFinnishName}
                        onChange={(e) => setCfFinnishName(e.target.value)}
                        placeholder="e.g., Proteiinipatukka"
                        className="w-full min-h-[40px] rounded-xl px-3 text-sm"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span style={{ color: "var(--muted)" }}>Brand (optional)</span>
                        <input
                          value={cfBrand}
                          onChange={(e) => setCfBrand(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl px-3 text-sm"
                        />
                      </label>
                      <label className="space-y-1">
                        <span style={{ color: "var(--muted)" }}>Default Serving (g)</span>
                        <input
                          type="number"
                          value={cfServing}
                          onChange={(e) => setCfServing(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl px-3 tabular-nums text-sm"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span style={{ color: "var(--muted)" }}>Barcode (EAN/UPC, optional)</span>
                      <div className="flex gap-2">
                        <input
                          value={cfBarcode}
                          onChange={(e) => setCfBarcode(e.target.value)}
                          placeholder="e.g., 6410405001234"
                          className="flex-1 min-h-[40px] rounded-xl px-3 tabular-nums text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setBarcodeTarget("custom");
                            setShowBarcode(true);
                          }}
                          className="px-3.5 min-h-[40px] rounded-xl surface-pill text-xs font-semibold flex items-center gap-1.5 shrink-0"
                        >
                          <Camera size={14} /> Scan
                        </button>
                      </div>
                    </label>

                    <div className="text-[11px] font-semibold pt-1" style={{ color: "var(--muted)" }}>
                      Core Macros per 100g
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span style={{ color: "var(--muted)" }}>Calories (kcal)</span>
                        <input
                          required
                          type="number"
                          step="0.1"
                          value={cfKcal}
                          onChange={(e) => setCfKcal(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl px-3 tabular-nums text-sm"
                        />
                      </label>
                      <label className="space-y-1">
                        <span style={{ color: "var(--muted)" }}>Protein (g)</span>
                        <input
                          required
                          type="number"
                          step="0.1"
                          value={cfProtein}
                          onChange={(e) => setCfProtein(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl px-3 tabular-nums text-sm"
                        />
                      </label>
                      <label className="space-y-1">
                        <span style={{ color: "var(--muted)" }}>Carbs (g)</span>
                        <input
                          required
                          type="number"
                          step="0.1"
                          value={cfCarbs}
                          onChange={(e) => setCfCarbs(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl px-3 tabular-nums text-sm"
                        />
                      </label>
                      <label className="space-y-1">
                        <span style={{ color: "var(--muted)" }}>Fat (g)</span>
                        <input
                          required
                          type="number"
                          step="0.1"
                          value={cfFat}
                          onChange={(e) => setCfFat(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl px-3 tabular-nums text-sm"
                        />
                      </label>
                    </div>

                    <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
                            Micronutrients & Other Nutrients (per 100g)
                          </span>
                          {filledExtrasCount > 0 && (
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                              style={{
                                backgroundColor: "var(--surface-2)",
                                color: "var(--primary)",
                              }}
                            >
                              {filledExtrasCount} filled
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const next: Record<string, boolean> = {};
                              for (const cat of catOrder) next[cat] = !allExpanded;
                              setCfOpenCats(next);
                            }}
                            className="text-[10px] font-semibold px-2 py-1 rounded-lg surface-pill"
                          >
                            {allExpanded ? "Collapse all" : "Expand all"}
                          </button>
                          {filledExtrasCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setCfExtras({})}
                              className="text-[10px] font-semibold px-2 py-1 rounded-lg surface-pill"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="text"
                        value={cfNutrientFilter}
                        onChange={(e) => setCfNutrientFilter(e.target.value)}
                        placeholder="Filter: Vitamin D, Iron, Omega-3, Salt, Leucine..."
                        className="w-full min-h-[38px] rounded-xl px-3 text-xs"
                      />

                      {grouped.length === 0 ? (
                        <div
                          className="text-[11px] py-3 text-center rounded-xl"
                          style={{ color: "var(--muted)", backgroundColor: "var(--surface-2)" }}
                        >
                          No matching nutrients.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {grouped.map(({ cat, label, items, filledInCat }) => {
                            const isOpen = Boolean(filterNorm) || Boolean(cfOpenCats[cat]);
                            return (
                              <div
                                key={cat}
                                className="rounded-xl border overflow-hidden"
                                style={{
                                  borderColor: "var(--border)",
                                  backgroundColor: "var(--surface-2)",
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCfOpenCats((prev) => ({ ...prev, [cat]: !prev[cat] }))
                                  }
                                  className="w-full flex items-center justify-between px-3 py-2 text-left"
                                >
                                  <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                                    {label}
                                    {filledInCat > 0 && (
                                      <span
                                        className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                                        style={{
                                          backgroundColor: "var(--surface)",
                                          color: "var(--primary)",
                                        }}
                                      >
                                        {filledInCat} filled
                                      </span>
                                    )}
                                  </span>
                                  <span
                                    className="flex items-center gap-1 text-[10px] tabular-nums"
                                    style={{ color: "var(--muted)" }}
                                  >
                                    {items.length}
                                    {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                  </span>
                                </button>

                                {isOpen && (
                                  <div className="grid grid-cols-2 gap-2 px-3 pb-3 pt-1">
                                    {items.map((def) => {
                                      const val = cfExtras[def.key] ?? "";
                                      const parsed = Number(val.trim().replace(",", "."));
                                      const isFilled =
                                        val.trim() !== "" && Number.isFinite(parsed) && parsed > 0;
                                      return (
                                        <label key={def.key} className="space-y-1">
                                          <span
                                            className="block truncate text-[10px]"
                                            style={{ color: isFilled ? "var(--text)" : "var(--muted)" }}
                                            title={`${def.name} (${def.unit})`}
                                          >
                                            {def.name} ({def.unit})
                                          </span>
                                          <input
                                            type="number"
                                            step="any"
                                            min="0"
                                            value={val}
                                            onChange={(e) =>
                                              setCfExtras((prev) => ({
                                                ...prev,
                                                [def.key]: e.target.value,
                                              }))
                                            }
                                            placeholder={
                                              def.key === "sodium" ? "0 (1g salt ≈ 393mg)" : "0"
                                            }
                                            className="w-full min-h-[36px] rounded-lg px-2.5 tabular-nums text-xs border"
                                            style={{
                                              borderColor: isFilled
                                                ? "var(--primary)"
                                                : "var(--border)",
                                            }}
                                          />
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div
                      className="sticky bottom-0 grid grid-cols-2 gap-2 pt-2 pb-1"
                      style={{ backgroundColor: "var(--surface)" }}
                    >
                      <button
                        type="button"
                        onClick={() => setAddFoodMode("search")}
                        className="min-h-[42px] rounded-xl surface-pill text-xs font-semibold"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        className="min-h-[42px] rounded-xl text-xs font-bold"
                        style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                      >
                        Save Food
                      </button>
                    </div>
                  </form>
                );
              })()
            ) : !selectedFood ? (
              <>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search foods (EN / FI) or brands..."
                    className="flex-1 min-h-[42px] rounded-xl px-3 py-2 text-sm"
                  />
                  <button
                    onClick={searchExternal}
                    disabled={searching}
                    className="px-3.5 min-h-[42px] rounded-xl surface-pill text-xs font-semibold flex items-center gap-1"
                  >
                    <Search size={14} /> {searching ? "..." : "Web"}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-[11px] font-semibold">
                  <button
                    onClick={() => setAddFoodMode("custom")}
                    className="surface-pill rounded-xl min-h-[40px] flex items-center justify-center gap-1"
                  >
                    <Plus size={13} /> Custom
                  </button>
                  <button
                    onClick={() => {
                      setShowAddFood(false);
                      setBarcodeTarget("lookup");
                      setShowBarcode(true);
                    }}
                    className="surface-pill rounded-xl min-h-[40px] flex items-center justify-center gap-1"
                  >
                    <Camera size={13} /> Scan
                  </button>
                  <button
                    onClick={() => {
                      setShowAddFood(false);
                      setGeminiState({ open: true, mode: "ingredient", query: searchQuery });
                    }}
                    className="surface-pill rounded-xl min-h-[40px] flex items-center justify-center gap-1"
                  >
                    <Sparkles size={13} /> AI
                  </button>
                  <button
                    onClick={() => {
                      setShowAddFood(false);
                      setGeminiState({ open: true, mode: "meal" });
                    }}
                    className="surface-pill rounded-xl min-h-[40px] flex items-center justify-center gap-1"
                  >
                    <Sparkles size={13} /> Plate
                  </button>
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {localResults.length === 0 && externalResults.length === 0 && (
                    <div className="surface-pill rounded-xl p-4 text-center space-y-2 text-xs">
                      <div style={{ color: "var(--muted)" }}>
                        No matches in your local library{searchQuery ? ` for "${searchQuery}"` : ""}.
                      </div>
                      <div className="flex justify-center gap-2">
                        {searchQuery.trim().length >= 2 && !searchedExternal && (
                          <button
                            onClick={searchExternal}
                            className="px-3 py-1.5 rounded-lg surface-pill font-semibold"
                          >
                            Search Web
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setCfName(searchQuery);
                            setAddFoodMode("custom");
                          }}
                          className="px-3 py-1.5 rounded-lg font-bold"
                          style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                        >
                          Create Custom Food
                        </button>
                      </div>
                    </div>
                  )}

                  {localResults.map((f) => (
                    <button
                      key={f.id || f.name}
                      onClick={() => {
                        setSelectedFood(f);
                        setGrams(String(f.servingSizeG || 100));
                      }}
                      className="w-full text-left p-3 rounded-xl surface-pill flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{f.name}</div>
                        <div className="text-[11px] tabular-nums" style={{ color: "var(--muted)" }}>
                          P {Math.round(f.nutrientsPer100g.protein ?? 0)}g • C{" "}
                          {Math.round(f.nutrientsPer100g.carbs ?? 0)}g • F{" "}
                          {Math.round(f.nutrientsPer100g.fat ?? 0)}g / 100g
                        </div>
                      </div>
                      <span className="tabular-nums font-semibold shrink-0">
                        {Math.round(f.nutrientsPer100g.calories ?? 0)} kcal
                      </span>
                    </button>
                  ))}

                  {externalResults.length > 0 && (
                    <div className="text-[11px] font-bold pt-2" style={{ color: "var(--muted)" }}>
                      Nordic DB &amp; Finnish Web Results (per 100g)
                    </div>
                  )}
                  {externalResults.map((f) => (
                    <button
                      key={f.externalId}
                      onClick={() => {
                        setSelectedFood(f);
                        setGrams(String(f.servingSizeG || 100));
                      }}
                      className="w-full text-left p-3 rounded-xl surface-pill flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{f.name}</div>
                        <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {f.brand ? `${f.brand} • ` : ""}
                          {f.source === "nordic"
                            ? "Nordic DB"
                            : f.source === "skaupat"
                            ? "S-Kaupat"
                            : f.source === "off"
                            ? "Open Food Facts"
                            : "USDA"}
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0">
                        {Math.round(f.nutrientsPer100g.calories ?? 0)} kcal
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowAddFood(false);
                    setSelectedFood(null);
                    setAddedInModalCount(0);
                  }}
                  className="w-full min-h-[44px] rounded-xl text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  {addedInModalCount > 0 ? `Done (${addedInModalCount} added)` : "Done"}
                </button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  logSelectedFood();
                }}
                className="space-y-3"
              >
                <div className="p-3 rounded-xl surface-pill space-y-1.5">
                  <div className="text-sm font-bold">{selectedFood.name}</div>
                  <div className="text-xs tabular-nums font-semibold">
                    {Math.round((selectedFood.nutrientsPer100g.calories ?? 0) * liveFactor)} kcal • P{" "}
                    {Math.round((selectedFood.nutrientsPer100g.protein ?? 0) * liveFactor)}g • C{" "}
                    {Math.round((selectedFood.nutrientsPer100g.carbs ?? 0) * liveFactor)}g • F{" "}
                    {Math.round((selectedFood.nutrientsPer100g.fat ?? 0) * liveFactor)}g
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: "var(--muted)" }}>
                    Per 100g: {Math.round(selectedFood.nutrientsPer100g.calories ?? 0)} kcal • P{" "}
                    {selectedFood.nutrientsPer100g.protein ?? 0}g • C{" "}
                    {selectedFood.nutrientsPer100g.carbs ?? 0}g • F{" "}
                    {selectedFood.nutrientsPer100g.fat ?? 0}g
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <span style={{ color: "var(--muted)" }}>Meal Group</span>
                  {mealGroups.length > 0 ? (
                    <ModernSelect
                      value={activeGroupId || mealGroups[0].id}
                      onChange={setActiveGroupId}
                      options={mealGroupOptions}
                      title="Select Meal Group"
                      className="w-full min-h-[42px]"
                    />
                  ) : (
                    <div className="surface-pill rounded-xl px-3 py-2.5 text-xs" style={{ color: "var(--muted)" }}>
                      Will create &quot;Meal 1&quot; automatically
                    </div>
                  )}
                </div>

                <label className="block space-y-1 text-xs">
                  <span style={{ color: "var(--muted)" }}>Amount (grams / ml)</span>
                  <input
                    type="number"
                    step="1"
                    value={grams}
                    onChange={(e) => setGrams(e.target.value)}
                    autoFocus
                    required
                    className="w-full min-h-[44px] rounded-xl px-3 text-base tabular-nums"
                  />
                </label>

                {/* Live Scaled Micronutrients List */}
                <div className="surface-pill rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold">Micronutrients &amp; Amino Acids</span>
                    <span className="tabular-nums" style={{ color: "var(--muted)" }}>
                      for {Number(grams) || 0}g
                    </span>
                  </div>
                  {(() => {
                    const topMacroKeys = new Set(["calories", "protein", "carbs", "fat"]);
                    const microGroups: Array<{ cat: NutrientCategory; title: string }> = [
                      { cat: "macro", title: "Fiber & Sugars" },
                      { cat: "fat", title: "Fats & Omegas" },
                      { cat: "vitamin", title: "Vitamins" },
                      { cat: "mineral", title: "Minerals" },
                      { cat: "amino", title: "Essential Amino Acids" },
                      { cat: "other", title: "Other" },
                      { cat: "custom", title: "Custom" },
                    ];
                    const hasAny = NUTRIENT_CATALOG.some(
                      (n) =>
                        !topMacroKeys.has(n.key) &&
                        (selectedFood.nutrientsPer100g[n.key] ?? 0) * liveFactor > 0
                    );
                    const hasNonSodiumMicro = NUTRIENT_CATALOG.some(
                      (n) =>
                        (n.category === "vitamin" ||
                          n.category === "amino" ||
                          (n.category === "mineral" && n.key !== "sodium")) &&
                        (selectedFood.nutrientsPer100g[n.key] ?? 0) > 0
                    );
                    const isExternalBasic =
                      (selectedFood.source === "off" ||
                        selectedFood.source === "skaupat" ||
                        selectedFood.source === "usda") &&
                      !hasNonSodiumMicro;
                    const basicBadge = isExternalBasic ? (
                      <div
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[11px] border"
                        style={{
                          borderColor: "var(--border)",
                          backgroundColor: "var(--card)",
                        }}
                      >
                        <span style={{ color: "var(--muted)" }}>
                          Basic label data only
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const name = selectedFood.name;
                            const barcode = selectedFood.barcode;
                            setShowAddFood(false);
                            setSelectedFood(null);
                            setGeminiState({
                              open: true,
                              mode: "ingredient",
                              query: name,
                              barcode: barcode || undefined,
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0"
                          style={{
                            backgroundColor: "var(--primary)",
                            color: "var(--on-primary)",
                          }}
                        >
                          <Sparkles size={11} /> Enrich with AI
                        </button>
                      </div>
                    ) : null;

                    if (!hasAny) {
                      return (
                        <div className="space-y-2">
                          <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                            No micronutrient details recorded for this food.
                          </div>
                          {basicBadge}
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        {basicBadge}
                        <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
                        {microGroups.map(({ cat, title }) => {
                          const list = NUTRIENT_CATALOG.filter(
                            (n) =>
                              n.category === cat &&
                              !topMacroKeys.has(n.key) &&
                              (selectedFood.nutrientsPer100g[n.key] ?? 0) * liveFactor > 0
                          );
                          if (list.length === 0) return null;
                          return (
                            <div key={cat} className="space-y-1">
                              <div
                                className="text-[10px] font-semibold uppercase tracking-wide"
                                style={{ color: "var(--muted)" }}
                              >
                                {title}
                              </div>
                              <div className="space-y-1">
                                {list.map((n) => {
                                  const scaled = roundNutrient(
                                    (selectedFood.nutrientsPer100g[n.key] ?? 0) * liveFactor
                                  );
                                  const rdi = targetByKey.get(n.key)?.rdi ?? n.rdi;
                                  const pct = rdi > 0 ? Math.round((scaled / rdi) * 100) : 0;
                                  return (
                                    <div
                                      key={n.key}
                                      className="flex items-baseline justify-between gap-2 text-[11px]"
                                    >
                                      <span className="truncate">{n.name}</span>
                                      <span className="tabular-nums shrink-0">
                                        <strong>{scaled}</strong> {n.unit}
                                        {rdi > 0 && (
                                          <span className="ml-1" style={{ color: "var(--muted)" }}>
                                            ({pct}%)
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl text-xs font-bold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
                >
                  Add to {activeMealName}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFood(null)}
                  className="w-full py-1.5 text-xs"
                  style={{ color: "var(--muted)" }}
                >
                  ← Back to search
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CREATE SAVED MEAL MODAL */}
      {showNewSavedMeal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <form
            onSubmit={createSavedMeal}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto bento-card p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Create Saved Meal</h2>
              <button
                type="button"
                aria-label="Close saved meal modal"
                onClick={() => setShowNewSavedMeal(false)}
                className="w-8 h-8 rounded-full surface-pill flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>
            <input
              required
              value={smName}
              onChange={(e) => setSmName(e.target.value)}
              placeholder="Meal name (e.g., Post-Workout Oats)"
              className="w-full min-h-[42px] rounded-xl px-3 text-sm"
            />
            {smItems.length > 0 && (
              <div className="space-y-1.5">
                {smItems.map((it, idx) => (
                  <div key={idx} className="surface-pill rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium flex-1">{it.name}</span>
                    <input
                      type="number"
                      value={it.grams}
                      onChange={(e) => {
                        const next = [...smItems];
                        next[idx].grams = Number(e.target.value) || 0;
                        setSmItems(next);
                      }}
                      className="w-16 min-h-[34px] rounded-lg px-1.5 text-center tabular-nums"
                    />
                    <span style={{ color: "var(--muted)" }}>g</span>
                    <button
                      type="button"
                      onClick={() => setSmItems(smItems.filter((_, i) => i !== idx))}
                      aria-label="Remove item"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="max-h-48 overflow-y-auto space-y-1.5 border-t pt-2" style={{ borderColor: "var(--border)" }}>
              <input
                type="text"
                value={smSearch}
                onChange={(e) => setSmSearch(e.target.value)}
                placeholder="Search foods (EN / FI)..."
                className="w-full min-h-[36px] rounded-lg px-2.5 text-xs"
              />
              {allLocalFoods
                .filter((f) => normalizeSearchText(f.name).includes(normalizeSearchText(smSearch)))
                .map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    if (f.id) {
                      setSmItems([...smItems, { foodItemId: f.id, name: f.name, grams: f.servingSizeG || 100 }]);
                    }
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg surface-pill text-xs flex justify-between"
                >
                  <span className="truncate">{f.name}</span>
                  <span className="tabular-nums shrink-0" style={{ color: "var(--muted)" }}>
                    {f.servingSizeG || 100}g
                  </span>
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={smItems.length === 0}
              className="w-full min-h-[44px] rounded-xl text-xs font-bold disabled:opacity-40"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              Save Meal
            </button>
          </form>
        </div>
      )}

      {showBarcode && (
        <BarcodeScannerModal
          onClose={() => {
            setShowBarcode(false);
            setBarcodeTarget("lookup");
          }}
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
          onCreateCustom={(barcode) => {
            setGeminiState({ open: false, mode: "ingredient" });
            setCfBarcode(barcode);
            setSelectedFood(null);
            setAddFoodMode("custom");
            setShowAddFood(true);
          }}
          onSaved={() => {
            flash("Saved AI estimate!");
            loadData(date);
          }}
        />
      )}

      <Toast
        message={toast.message}
        onUndo={toast.onUndo}
        onDismiss={() => setToast({ message: "" })}
      />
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
