"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { KEYS, readString, writeString } from "@/lib/storage";
import { Button } from "./Button";
import { Tooltip } from "./Tooltip";

type Theme = "system" | "light" | "dark";
const ORDER: Theme[] = ["system", "light", "dark"];
const LABEL: Record<Theme, string> = { system: "Theme: match system", light: "Theme: light", dark: "Theme: dark" };

function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

// Cycles system, light, dark. The choice is saved (when storage works) and
// applied before paint by the script in layout.tsx.
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const saved = readString(KEYS.theme);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser-only value after mount
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    apply(next);
    writeString(KEYS.theme, next === "system" ? null : next);
  }
  function cycle() {
    choose(ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length]);
  }

  // The command palette asks for a theme with this event.
  useEffect(() => {
    const on = (e: Event) => {
      const t = (e as CustomEvent<Theme>).detail;
      if (ORDER.includes(t)) choose(t);
    };
    window.addEventListener("verbatim:theme", on);
    return () => window.removeEventListener("verbatim:theme", on);
  }, []);

  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <Tooltip content={LABEL[theme]} side="bottom">
      <Button variant="ghost" size="icon" onClick={cycle} aria-label={`${LABEL[theme]}. Click to change.`}>
        <Icon className="h-4 w-4" aria-hidden />
      </Button>
    </Tooltip>
  );
}
