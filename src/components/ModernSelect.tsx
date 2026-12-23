"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { normalizeSearchText } from "@/lib/nutrients";

export interface ModernSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface ModernSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ModernSelectOption[];
  placeholder?: string;
  title?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  ariaLabel?: string;
}

export function ModernSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  title = "Select Option",
  searchable = false,
  searchPlaceholder = "Search...",
  className = "",
  ariaLabel,
}: ModernSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return options;
    return options.filter((o) =>
      normalizeSearchText(`${o.label} ${o.sublabel ?? ""} ${o.badge ?? ""}`).includes(q)
    );
  }, [options, query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel || title}
        className={`surface-pill rounded-xl min-h-[38px] px-3 flex items-center justify-between gap-2 text-xs font-semibold transition-colors active:scale-[0.99] ${className}`}
      >
        <span className={`truncate ${selected ? "" : "opacity-60"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={14} className="shrink-0 opacity-70" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-[2px] p-3"
          onClick={() => {
            setOpen(false);
            setQuery("");
          }}
        >
          <div
            className="w-full max-w-md bento-card p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <div className="w-10 h-1 rounded-full" style={{ backgroundColor: "var(--border)" }} />
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">{title}</h3>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery("");
                }}
                aria-label="Close picker"
                className="w-8 h-8 rounded-full surface-pill flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>

            {searchable && (
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 opacity-60"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  autoFocus
                  className="w-full min-h-[40px] rounded-xl pl-9 pr-8 text-xs"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 opacity-60"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}

            <div className="max-h-[55dvh] overflow-y-auto space-y-1 pr-0.5">
              {filtered.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: "var(--muted)" }}>
                  No matching options.
                </div>
              ) : (
                filtered.map((opt) => {
                  const isActive = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        setQuery("");
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors"
                      style={
                        isActive
                          ? {
                              backgroundColor: "var(--primary)",
                              color: "var(--on-primary)",
                            }
                          : {
                              backgroundColor: "var(--surface)",
                              color: "var(--text)",
                            }
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold truncate">{opt.label}</span>
                          {opt.badge && (
                            <span
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                              style={
                                isActive
                                  ? {
                                      backgroundColor: "color-mix(in srgb, var(--on-primary) 16%, transparent)",
                                      color: "var(--on-primary)",
                                    }
                                  : {
                                      backgroundColor: "color-mix(in srgb, var(--status-ok) 15%, var(--card))",
                                      color: "var(--status-ok)",
                                    }
                              }
                            >
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.sublabel && (
                          <div
                            className="text-[10px] capitalize truncate mt-0.5"
                            style={{
                              color: isActive
                                ? "color-mix(in srgb, var(--on-primary) 75%, transparent)"
                                : "var(--muted)",
                            }}
                          >
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      {isActive && <Check size={15} className="shrink-0" strokeWidth={2.5} />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
