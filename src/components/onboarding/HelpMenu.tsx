"use client";

import { BarChart3, BookOpen, Command, HelpCircle, Keyboard, Lightbulb, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Kbd } from "@/components/ui/Kbd";

const item = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-surface-2 focus-visible:bg-surface-2";

// A small menu: shortcuts, show tips again, and the explainer page.
export function HelpMenu({ onShortcuts, onResetTips, onCommands }: { onShortcuts: () => void; onResetTips: () => void; onCommands?: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[data-menu-item]")?.focus();
    function onDown(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close();
        }
        if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
          e.preventDefault();
          const items = [...(root.current?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? [])];
          const i = items.indexOf(document.activeElement as HTMLElement);
          items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        }
      }}
    >
      <Button ref={button} variant="ghost" size="sm" aria-label="Help" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <HelpCircle className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Help</span>
      </Button>
      {open && (
        <div role="menu" aria-label="Help" className="absolute right-0 z-50 mt-1.5 w-60 animate-rise-in border border-rule bg-surface p-1 shadow-lg">
          {onCommands && (
            <button
              role="menuitem"
              data-menu-item
              className={item}
              onClick={() => {
                setOpen(false);
                onCommands();
              }}
            >
              <Command className="h-4 w-4 text-ink-muted" aria-hidden />
              <span className="flex-1">Commands</span>
              <Kbd>Ctrl K</Kbd>
            </button>
          )}
          <button
            role="menuitem"
            data-menu-item
            className={item}
            onClick={() => {
              setOpen(false);
              onShortcuts();
            }}
          >
            <Keyboard className="h-4 w-4 text-ink-muted" aria-hidden />
            <span className="flex-1">Keyboard shortcuts</span>
            <Kbd>?</Kbd>
          </button>
          <button
            role="menuitem"
            data-menu-item
            className={item}
            onClick={() => {
              onResetTips();
              close();
            }}
          >
            <Lightbulb className="h-4 w-4 text-ink-muted" aria-hidden />
            Show tips again
          </button>
          <Link role="menuitem" data-menu-item className={item} href="/how-it-works" onClick={() => setOpen(false)}>
            <BookOpen className="h-4 w-4 text-ink-muted" aria-hidden />
            How the quote check works
          </Link>
          <Link role="menuitem" data-menu-item className={item} href="/privacy" onClick={() => setOpen(false)}>
            <Lock className="h-4 w-4 text-ink-muted" aria-hidden />
            Privacy
          </Link>
          <Link role="menuitem" data-menu-item className={item} href="/eval" onClick={() => setOpen(false)}>
            <BarChart3 className="h-4 w-4 text-ink-muted" aria-hidden />
            Accuracy
          </Link>
        </div>
      )}
    </div>
  );
}
