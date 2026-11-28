import type { ReactNode } from "react";
import { cn } from "./cn";

// A quiet, left-aligned panel for "nothing here" and "something went wrong".
// `kicker` is the small mono label above the title. An icon is optional.
export function EmptyState({ title, children, action, icon, kicker, className }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode; kicker?: string; className?: string }) {
  return (
    <div className={cn("reg w-full border border-line bg-surface p-6 text-left sm:p-8", className)}>
      {kicker && <p className="label text-ink">{kicker}</p>}
      {icon && <div className="mt-3 text-ink-faint">{icon}</div>}
      <p className="font-serif mt-2 text-xl font-medium text-ink">{title}</p>
      {children && <div className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
