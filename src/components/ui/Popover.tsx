"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./Button";
import { cn } from "./cn";

// A button that opens a small panel under it. Closes on Esc, on a click
// outside, and when focus leaves. `children` gets a close function.
export function Popover({
  label,
  buttonProps,
  panelClassName,
  align = "right",
  children,
}: {
  label: ReactNode;
  buttonProps?: Omit<ButtonProps, "children" | "onClick">;
  panelClassName?: string;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={root} className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
      <Button {...buttonProps} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id}>
        {label}
      </Button>
      {open && (
        <div id={id} className={cn("absolute top-full z-50 mt-1.5 animate-rise-in rounded-lg border border-line bg-surface p-2 shadow-lg", align === "right" ? "right-0" : "left-0", panelClassName)}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
