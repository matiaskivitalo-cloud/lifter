"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Utensils,
  Plus,
  Dumbbell,
  TrendingUp,
  Sun,
  Moon,
  Settings,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";

interface AppShellProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  onQuickAdd?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  rightSlot,
  onQuickAdd,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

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
        <div className="min-w-0">
          {subtitle && (
            <div className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>
              {subtitle}
            </div>
          )}
          <h1 className="text-xl font-bold tracking-tight truncate">{title}</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot}
          <button
            onClick={toggleTheme}
            aria-label="Toggle color mode"
            className="w-9 h-9 rounded-full surface-pill flex items-center justify-center"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link
            href="/settings"
            aria-label="Settings"
            className="w-9 h-9 rounded-full surface-pill flex items-center justify-center"
            style={{
              color: isActive("/settings") ? "var(--primary)" : "var(--text)",
            }}
          >
            <Settings size={16} />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-4 pb-28 space-y-3.5">{children}</main>

      {/* 5-Tab Bottom Navigation Bar (Layout 1: Bento Hub + Tab Bar) */}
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
            className="flex flex-col items-center gap-1 py-1"
            style={{ color: isActive("/") ? "var(--primary)" : "var(--muted)" }}
          >
            <Home size={20} strokeWidth={isActive("/") ? 2.4 : 1.8} />
            <span>Today</span>
          </Link>

          <Link
            href="/food"
            className="flex flex-col items-center gap-1 py-1"
            style={{ color: isActive("/food") ? "var(--primary)" : "var(--muted)" }}
          >
            <Utensils size={20} strokeWidth={isActive("/food") ? 2.4 : 1.8} />
            <span>Food</span>
          </Link>

          <div className="flex justify-center">
            {onQuickAdd ? (
              <button
                onClick={onQuickAdd}
                aria-label="Quick Add"
                className="w-12 h-12 -mt-5 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--primary)",
                  color: "var(--on-primary)",
                }}
              >
                <Plus size={24} strokeWidth={2.5} />
              </button>
            ) : (
              <Link
                href="/food?quick=1"
                aria-label="Quick Add"
                className="w-12 h-12 -mt-5 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--primary)",
                  color: "var(--on-primary)",
                }}
              >
                <Plus size={24} strokeWidth={2.5} />
              </Link>
            )}
          </div>

          <Link
            href="/lift"
            className="flex flex-col items-center gap-1 py-1"
            style={{ color: isActive("/lift") ? "var(--primary)" : "var(--muted)" }}
          >
            <Dumbbell size={20} strokeWidth={isActive("/lift") ? 2.4 : 1.8} />
            <span>Lift</span>
          </Link>

          <Link
            href="/stats"
            className="flex flex-col items-center gap-1 py-1"
            style={{ color: isActive("/stats") ? "var(--primary)" : "var(--muted)" }}
          >
            <TrendingUp size={20} strokeWidth={isActive("/stats") ? 2.4 : 1.8} />
            <span>Stats</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
