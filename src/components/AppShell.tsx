"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Utensils,
  Plus,
  Dumbbell,
  TrendingUp,
  Sun,
  Moon,
  Settings,
  Camera,
  Sparkles,
  Scale,
  Droplets,
  ChevronLeft,
  X,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { todayIsoDate } from "@/lib/nutrients";
import { Toast } from "./Toast";

interface AppShellProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
  hideSettingsButton?: boolean;
  hideBottomNav?: boolean;
  onQuickAdd?: () => void;
  onQuickWeigh?: () => void;
  onQuickActionDone?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  backHref,
  backLabel,
  rightSlot,
  hideSettingsButton = false,
  hideBottomNav = false,
  onQuickAdd,
  onQuickWeigh,
  onQuickActionDone,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [shellToast, setShellToast] = useState("");
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const isEditable = (el: Element | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLElement && el.isContentEditable);

    const updateKeyboardState = () => {
      const vv = window.visualViewport;
      if (isEditable(document.activeElement) && vv && vv.height < window.innerHeight * 0.78) {
        setKeyboardOpen(true);
      } else {
        setKeyboardOpen(false);
      }
    };

    const onFocusIn = () => {
      setTimeout(updateKeyboardState, 80);
    };
    const onFocusOut = () => {
      setTimeout(updateKeyboardState, 80);
    };

    window.visualViewport?.addEventListener("resize", updateKeyboardState);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      window.visualViewport?.removeEventListener("resize", updateKeyboardState);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  async function addQuickWater() {
    setSheetOpen(false);
    await fetch("/api/quick-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: todayIsoDate(),
        nutrientKey: "water",
        label: "Water",
        amount: 500,
        unit: "ml",
      }),
    });
    setShellToast("Added +500ml Water");
    setTimeout(() => setShellToast(""), 2500);
    onQuickActionDone?.();
  }

  return (
    <div className="min-h-dvh flex flex-col max-w-2xl mx-auto relative">
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 safe-top px-4 pb-3 pt-3 flex items-center justify-between gap-3 border-b backdrop-blur-md"
        style={{
          backgroundColor: "color-mix(in srgb, var(--bg) 88%, transparent)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {backHref && (
            <Link
              href={backHref}
              aria-label={backLabel || "Go back"}
              className="w-9 h-9 rounded-full surface-pill flex items-center justify-center shrink-0"
            >
              <ChevronLeft size={18} />
            </Link>
          )}
          <div className="min-w-0">
            {subtitle && (
              <div className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>
                {subtitle}
              </div>
            )}
            <h1 className="text-xl font-bold tracking-tight truncate">{title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot}
          <button
            onClick={toggleTheme}
            aria-label="Toggle color mode"
            className="w-10 h-10 rounded-full surface-pill flex items-center justify-center"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {!hideSettingsButton && (
            <Link
              href="/settings"
              aria-label="Settings"
              className="w-10 h-10 rounded-full surface-pill flex items-center justify-center"
              style={{
                color: isActive("/settings") ? "var(--primary)" : "var(--text)",
              }}
            >
              <Settings size={17} />
            </Link>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 px-4 pt-4 space-y-3.5 ${hideBottomNav ? "pb-8" : "pb-28"}`}>{children}</main>

      {/* 5-Tab Bottom Navigation Bar (Layout 1: Bento Hub + Tab Bar) */}
      {!hideBottomNav && !keyboardOpen && (
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t safe-bottom backdrop-blur-md"
        style={{
          backgroundColor: "color-mix(in srgb, var(--surface) 92%, transparent)",
          borderColor: "var(--border)",
        }}
      >
        <div className="max-w-2xl mx-auto px-2 pt-1.5 pb-1 grid grid-cols-5 items-center text-[11px] font-medium">
          <Link
            href="/"
            className="flex flex-col items-center gap-1 py-1.5"
            style={{ color: isActive("/") ? "var(--primary)" : "var(--muted)" }}
          >
            <Home size={20} strokeWidth={isActive("/") ? 2.4 : 1.8} />
            <span>Today</span>
          </Link>

          <Link
            href="/food"
            className="flex flex-col items-center gap-1 py-1.5"
            style={{ color: isActive("/food") ? "var(--primary)" : "var(--muted)" }}
          >
            <Utensils size={20} strokeWidth={isActive("/food") ? 2.4 : 1.8} />
            <span>Food</span>
          </Link>

          <div className="flex justify-center">
            <button
              onClick={() => setSheetOpen(true)}
              aria-label="Quick Add"
              className="w-12 h-12 -mt-5 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--on-primary)",
              }}
            >
              <Plus size={24} strokeWidth={2.5} />
            </button>
          </div>

          <Link
            href="/lift"
            className="flex flex-col items-center gap-1 py-1.5"
            style={{ color: isActive("/lift") ? "var(--primary)" : "var(--muted)" }}
          >
            <Dumbbell size={20} strokeWidth={isActive("/lift") ? 2.4 : 1.8} />
            <span>Lift</span>
          </Link>

          <Link
            href="/stats"
            className="flex flex-col items-center gap-1 py-1.5"
            style={{ color: isActive("/stats") ? "var(--primary)" : "var(--muted)" }}
          >
            <TrendingUp size={20} strokeWidth={isActive("/stats") ? 2.4 : 1.8} />
            <span>Stats</span>
          </Link>
        </div>
      </nav>
      )}

      {/* Unified Quick Action Bottom Sheet (identical across every tab) */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 pb-5"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="w-full max-w-md bento-card p-4 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pb-1">
              <div className="w-10 h-1 rounded-full" style={{ backgroundColor: "var(--border)" }} />
            </div>
            <div className="flex items-center justify-between pb-1">
              <span className="text-sm font-bold">Quick Action</span>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close quick actions"
                className="w-9 h-9 rounded-full surface-pill flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                if (onQuickAdd) {
                  onQuickAdd();
                } else {
                  router.push("/food?quick=1");
                }
              }}
              className="w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3 text-sm font-bold"
              style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
            >
              <Utensils size={18} /> Log Food
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  router.push("/food?barcode=1");
                }}
                className="min-h-[44px] px-3 rounded-xl surface-pill flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <Camera size={16} /> Scan Barcode
              </button>
              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  router.push("/food?ai=label");
                }}
                className="min-h-[44px] px-3 rounded-xl surface-pill flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <Sparkles size={16} /> AI Food Scan
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={addQuickWater}
                className="min-h-[44px] px-3 rounded-xl surface-pill flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <Droplets size={16} /> +500 ml Water
              </button>
              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  if (onQuickWeigh) {
                    onQuickWeigh();
                  } else {
                    router.push("/?weigh=1");
                  }
                }}
                className="min-h-[44px] px-3 rounded-xl surface-pill flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <Scale size={16} /> Log Weight
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                router.push("/lift");
              }}
              className="w-full min-h-[44px] px-4 rounded-xl surface-pill flex items-center gap-3 text-sm font-semibold"
            >
              <Dumbbell size={18} /> Start / Resume Workout
            </button>
          </div>
        </div>
      )}

      <Toast message={shellToast} />
    </div>
  );
}
