import type { ReactNode } from "react";
import { cn } from "./cn";
import { QuoteMark } from "./QuoteMark";

export function EmptyState({ title, children, action, icon, className }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <div className="mb-3 text-line-strong">{icon ?? <QuoteMark className="h-8 w-auto" />}</div>
      <p className="font-serif text-lg text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-ink-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
