"use client";

import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: "success" | "error" | "info";
  action?: { label: string; onClick: () => void };
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

const ToastContext = createContext<(t: ToastInput) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info };
const TONES = { success: "text-verified", error: "text-danger", info: "text-ink-muted" };
const EDGE = { success: "border-l-verified", error: "border-l-danger", info: "border-l-line-strong" };

// Toasts appear bottom right and are announced politely to screen readers.
// Errors stay until dismissed; others go away after a few seconds.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (t: ToastInput) => {
      const id = next.current++;
      setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
      const ms = t.durationMs ?? (t.tone === "error" ? 0 : 5000);
      if (ms > 0) setTimeout(() => dismiss(id), ms);
    },
    [dismiss],
  );

  const value = useMemo(() => toast, [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(92vw,22rem)] flex-col gap-2 print:hidden">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone ?? "info"];
          return (
            <div key={t.id} className={cn("pointer-events-auto flex animate-rise-in gap-3 border border-l-4 border-rule bg-surface p-3 text-sm shadow-lg", EDGE[t.tone ?? "info"])}>
              <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", TONES[t.tone ?? "info"])} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-ink-muted">{t.description}</p>}
                {t.action && (
                  <button
                    type="button"
                    className="label mt-1.5 text-verified-ink underline underline-offset-2"
                    onClick={() => {
                      t.action!.onClick();
                      dismiss(t.id);
                    }}
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="h-6 w-6 shrink-0 rounded text-ink-muted hover:bg-surface-2">
                <X className="mx-auto h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
