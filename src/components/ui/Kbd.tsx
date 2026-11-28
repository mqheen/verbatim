import type { ReactNode } from "react";

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-5 items-center justify-center rounded border border-line-strong bg-surface-2 px-1 font-mono text-[11px] leading-4 text-ink shadow-[inset_0_-1px_0_var(--line-strong)]">
      {children}
    </kbd>
  );
}
