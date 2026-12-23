"use client";

interface ToastProps {
  message: string;
  onUndo?: () => void;
  onDismiss?: () => void;
}

export function Toast({ message, onUndo, onDismiss }: ToastProps) {
  if (!message) return null;

  return (
    <div className="fixed bottom-24 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto max-w-md w-full rounded-2xl px-4 py-3 text-xs font-medium shadow-xl flex items-center justify-between gap-3 border"
        style={{
          backgroundColor: "var(--card)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        <span className="truncate">{message}</span>
        <div className="flex items-center gap-2 shrink-0">
          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="px-2.5 py-1 rounded-lg text-xs font-bold"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--on-primary)",
              }}
            >
              Undo
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs font-semibold px-1"
              style={{ color: "var(--muted)" }}
            >
              OK
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
