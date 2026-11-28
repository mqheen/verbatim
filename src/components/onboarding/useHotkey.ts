"use client";

import { useEffect, useRef } from "react";
import { isTypingTarget } from "@/lib/shortcuts";

// Runs `handler` when `key` is pressed anywhere, except while typing in a field
// or with Ctrl/Cmd/Alt held.
export function useHotkey(key: string, handler: (e: KeyboardEvent) => void, enabled = true) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!enabled) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== key || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      ref.current(e);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [key, enabled]);
}
