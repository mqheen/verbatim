"use client";

import { useId, useRef, type ReactNode } from "react";
import { cn } from "./cn";

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

// A segmented tab list. Arrow keys move between tabs (WAI-ARIA tabs pattern).
// Panels are rendered by the caller; pass `idFor` ids to aria-controls if needed.
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  size = "md",
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function move(from: number, dir: 1 | -1) {
    const n = items.length;
    for (let step = 1; step <= n; step++) {
      const i = (from + dir * step + n) % n;
      if (!items[i].disabled) {
        refs.current[i]?.focus();
        onChange(items[i].value);
        return;
      }
    }
  }

  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex rounded-md border border-line bg-surface-2 p-0.5", className)}>
      {items.map((it, i) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${id}-${it.value}`}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={it.disabled}
            onClick={() => onChange(it.value)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              e.preventDefault();
              move(i, e.key === "ArrowRight" ? 1 : -1);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[5px] font-medium transition-colors duration-150 disabled:opacity-40",
              size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-sm",
              active ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink",
            )}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
