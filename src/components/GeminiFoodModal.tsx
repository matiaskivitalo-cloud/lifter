"use client";

import { useEffect, useState } from "react";
import { X, Sparkles, Camera, Utensils } from "lucide-react";

type Mode = "ingredient" | "label" | "meal";

interface GeminiFoodModalProps {
  initialMode?: Mode;
  initialQuery?: string;
  initialBarcode?: string;
  mealGroupId: string;
  date: string;
  onClose: () => void;
  onSaved: () => void;
  onCreateCustom?: (barcode: string) => void;
}

interface ReviewItem {
  name: string;
  brand?: string;
  barcode?: string;
  servingSizeG: number;
  servingLabel: string;
  gramsToLog: number;
  notes?: string;
  nutrientsPer100g: Record<string, number>;
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve({ base64: result, mimeType: file.type || "image/jpeg" });
    };
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

export function GeminiFoodModal({
  initialMode = "ingredient",
  initialQuery = "",
  initialBarcode = "",
  mealGroupId,
  date,
  onClose,
  onSaved,
  onCreateCustom,
}: GeminiFoodModalProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [query, setQuery] = useState(initialQuery);
  const [hint, setHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => setAiConfigured(Boolean(d.geminiConfigured)))
      .catch(() => setAiConfigured(null));
  }, []);

  async function runIngredientLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setError("");
    setLoading(true);
    setReviewItems([]);
    try {
      const res = await fetch("/api/ai/ingredient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: query.trim(), barcode: initialBarcode || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lookup failed.");
      const est = data.estimate;
      setReviewItems([
        {
          name: est.name,
          brand: est.brand,
          barcode: initialBarcode || undefined,
          servingSizeG: est.servingSizeG || 100,
          servingLabel: est.servingLabel || "100g",
          gramsToLog: est.servingSizeG || 100,
          notes: est.notes,
          nutrientsPer100g: est.nutrientsPer100g || {},
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePhotoUpload(file: File | undefined, target: "label" | "meal") {
    if (!file) return;
    setError("");
    setLoading(true);
    setReviewItems([]);
    try {
      const { base64, mimeType } = await fileToBase64(file);
      const endpoint = target === "label" ? "/api/ai/label-scan" : "/api/ai/meal-photo";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target === "label"
            ? { imageBase64: base64, mimeType }
            : { imageBase64: base64, mimeType, hint: hint.trim() || undefined }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Photo analysis failed.");

      if (target === "label") {
        const est = data.estimate;
        setReviewItems([
          {
            name: est.name,
            brand: est.brand,
            barcode: initialBarcode || undefined,
            servingSizeG: est.servingSizeG || 100,
            servingLabel: est.servingLabel || "100g",
            gramsToLog: est.servingSizeG || 100,
            notes: est.notes,
            nutrientsPer100g: est.nutrientsPer100g || {},
          },
        ]);
      } else {
        const est = data.estimate;
        setReviewItems(
          (est.items || []).map(
            (it: { name: string; estimatedGrams: number; nutrientsPer100g: Record<string, number> }) => ({
              name: it.name,
              servingSizeG: it.estimatedGrams || 100,
              servingLabel: `${Math.round(it.estimatedGrams || 100)}g`,
              gramsToLog: it.estimatedGrams || 100,
              notes: est.notes,
              nutrientsPer100g: it.nutrientsPer100g || {},
            })
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo scan failed.");
    } finally {
      setLoading(false);
    }
  }

  async function saveAndLog() {
    if (reviewItems.length === 0) return;
    setSaving(true);
    setError("");
    try {
      for (const item of reviewItems) {
        // 1. Save food to local library
        const foodRes = await fetch("/api/foods", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: item.name,
            brand: item.brand,
            barcode: item.barcode,
            source: "gemini",
            servingSizeG: item.servingSizeG,
            servingLabel: item.servingLabel,
            nutrientsPer100g: item.nutrientsPer100g,
          }),
        });
        const foodData = await foodRes.json();
        const savedFoodId = foodData?.food?.id;

        // 2. Log to selected meal group if provided
        if (mealGroupId) {
          await fetch("/api/meals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "log_food",
              mealGroupId,
              date,
              foodItemId: savedFoodId,
              customName: item.name,
              grams: item.gramsToLog,
              nutrientsPer100g: item.nutrientsPer100g,
            }),
          });
        }
      }
      onSaved();
      onClose();
    } catch {
      setError("Failed to save items.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
      <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto bento-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Sparkles size={16} /> Gemini AI Nutrition
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full surface-pill flex items-center justify-center"
            aria-label="Close Gemini modal"
          >
            <X size={16} />
          </button>
        </div>

        {initialBarcode && onCreateCustom && (
          <div
            className="text-xs p-3 rounded-xl border space-y-2"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
            }}
          >
            <div style={{ color: "var(--muted)" }}>
              Barcode <strong className="tabular-nums" style={{ color: "var(--text)" }}>{initialBarcode}</strong> not found — use AI below or enter it manually.
            </div>
            <button
              type="button"
              onClick={() => onCreateCustom(initialBarcode)}
              className="w-full min-h-[38px] rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              Create Custom Food Manually
            </button>
          </div>
        )}

        {/* Mode Switch */}
        {aiConfigured === false && (
          <div
            className="text-xs p-3 rounded-xl border leading-relaxed"
            style={{
              borderColor: "var(--status-low)",
              backgroundColor: "color-mix(in srgb, var(--status-low) 12%, var(--surface))",
            }}
          >
            AI food scanning is currently turned off because no Gemini API key is set up yet. You can still use <strong>Add Food → Custom</strong> or <strong>Search Web</strong> anytime.
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl surface-pill text-xs font-medium">
          {(
            [
              ["ingredient", "By Name"],
              ["label", "Label Photo"],
              ["meal", "Meal Photo"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setError("");
                setReviewItems([]);
              }}
              className="py-1.5 rounded-lg transition-colors"
              style={
                mode === id
                  ? { backgroundColor: "var(--primary)", color: "var(--on-primary)", fontWeight: 700 }
                  : { color: "var(--muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "ingredient" && (
          <form onSubmit={runIngredientLookup} className="space-y-3">
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Enter a missing ingredient or product. Gemini fills macros, fats (incl. Ω-3/6), vitamins, minerals &amp; amino acids per 100g.
            </p>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Finnish Karelian Pie or Valio ProFeel Pudding"
              className="w-full rounded-xl px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading || aiConfigured === false}
              className="w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              <Sparkles size={14} /> {loading ? "Analyzing..." : "Estimate Nutrients"}
            </button>
          </form>
        )}

        {mode === "label" && (
          <div className="space-y-3">
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Snap or upload a photo of a nutrition label. Gemini converts values to per 100g for you to review.
            </p>
            <label
              className={`w-full py-6 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-2 text-xs font-semibold ${
                aiConfigured === false ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
              }`}
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            >
              <Camera size={22} />
              <span>{loading ? "Scanning label..." : "Take / Choose Label Photo"}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={loading || aiConfigured === false}
                onChange={(e) => handlePhotoUpload(e.target.files?.[0], "label")}
              />
            </label>
          </div>
        )}

        {mode === "meal" && (
          <div className="space-y-3">
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Take a photo of a plated meal to estimate portions and full nutrients.
            </p>
            <input
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="Optional hint (e.g., cooked in 1 tbsp olive oil)"
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
            <label
              className={`w-full py-6 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-2 text-xs font-semibold ${
                aiConfigured === false ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
              }`}
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            >
              <Utensils size={22} />
              <span>{loading ? "Estimating meal..." : "Take / Choose Meal Photo"}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={loading || aiConfigured === false}
                onChange={(e) => handlePhotoUpload(e.target.files?.[0], "meal")}
              />
            </label>
          </div>
        )}

        {error && (
          <div className="text-xs p-3 rounded-xl surface-pill" style={{ color: "var(--status-ul)" }}>
            {error}
          </div>
        )}

        {/* Review Before Saving */}
        {reviewItems.length > 0 && (
          <div className="space-y-3 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs font-bold">Review &amp; Edit Before Saving</div>
            {reviewItems.map((item, idx) => (
              <div key={idx} className="p-3 rounded-xl surface-pill space-y-2.5 text-xs">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => {
                    const next = [...reviewItems];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setReviewItems(next);
                  }}
                  className="w-full rounded-lg px-2.5 py-1.5 font-semibold"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                      Amount to log (g)
                    </span>
                    <input
                      type="number"
                      value={item.gramsToLog}
                      onChange={(e) => {
                        const next = [...reviewItems];
                        next[idx] = { ...next[idx], gramsToLog: Number(e.target.value) || 0 };
                        setReviewItems(next);
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                      Kcal / 100g
                    </span>
                    <input
                      type="number"
                      value={item.nutrientsPer100g.calories ?? 0}
                      onChange={(e) => {
                        const next = [...reviewItems];
                        next[idx] = {
                          ...next[idx],
                          nutrientsPer100g: {
                            ...next[idx].nutrientsPer100g,
                            calories: Number(e.target.value) || 0,
                          },
                        };
                        setReviewItems(next);
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 tabular-nums"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums text-[11px]" style={{ color: "var(--muted)" }}>
                  <span>P {item.nutrientsPer100g.protein ?? 0}g</span>
                  <span>C {item.nutrientsPer100g.carbs ?? 0}g</span>
                  <span>F {item.nutrientsPer100g.fat ?? 0}g</span>
                </div>
                {item.notes && (
                  <p className="text-[11px] leading-snug" style={{ color: "var(--muted)" }}>
                    {item.notes}
                  </p>
                )}
              </div>
            ))}
            <button
              onClick={saveAndLog}
              disabled={saving}
              className="w-full py-2.5 rounded-xl text-xs font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              {saving
                ? "Saving..."
                : mealGroupId
                ? `Save to Library & Log ${reviewItems.length} Item(s)`
                : "Save to Food Library"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
