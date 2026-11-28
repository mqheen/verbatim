"use client";

import { cloneElement, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { cn } from "./cn";

// A small tooltip shown on hover and keyboard focus. The trigger gets
// aria-describedby, so screen readers read the tip too. Esc hides it.
// The bubble is fixed to the viewport, so scrolling containers never clip it,
// and it flips below the trigger when there is no room above.
export function Tooltip({
  content,
  children,
  side = "top",
  className,
}: {
  content: ReactNode;
  children: ReactElement<{ "aria-describedby"?: string }>;
  side?: "top" | "bottom";
  className?: string;
}) {
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !wrap.current || !bubble.current) return;
    const t = wrap.current.getBoundingClientRect();
    const b = bubble.current.getBoundingClientRect();
    const gap = 6;
    const above = t.top - b.height - gap;
    const below = t.bottom + gap;
    const top = side === "top" ? (above >= 4 ? above : below) : below + b.height <= window.innerHeight - 4 ? below : above;
    const left = Math.min(Math.max(t.left + t.width / 2 - b.width / 2, 4), window.innerWidth - b.width - 4);
    setPos({ left, top });
  }, [open, side, content]);

  return (
    <span
      ref={wrap}
      className={cn("inline-flex", className)}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span
        ref={bubble}
        id={id}
        role="tooltip"
        hidden={!open}
        style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }}
        className="pointer-events-none fixed z-[70] w-max max-w-64 rounded-md bg-primary px-2 py-1 text-xs leading-snug text-primary-ink shadow-md"
      >
        {content}
      </span>
    </span>
  );
}
