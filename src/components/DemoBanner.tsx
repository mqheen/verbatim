"use client";

import { Info } from "lucide-react";
import { useEffect } from "react";

// Shown on every page of the app in demo mode, so nobody is surprised by the limits.
export function DemoBanner() {
  // The three-zone workspace sizes itself to the viewport minus the header. On
  // wide screens the banner is one line (2rem), so it reports that height.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--banner-h", "2rem");
    return () => {
      root.style.removeProperty("--banner-h");
    };
  }, []);
  return (
    <div role="note" className="border-b border-line bg-surface-2 px-4 py-2 text-center text-xs text-ink-muted lg:flex lg:h-8 lg:items-center lg:justify-center lg:gap-1.5 lg:py-0 print:hidden">
      <Info className="mr-1.5 inline h-3.5 w-3.5 align-text-bottom" aria-hidden />
      <span className="font-medium text-ink">Public demo.</span> Only the sample documents can be reviewed, uploads are off, and there is a limit on reviews per visitor and per day.
    </div>
  );
}
