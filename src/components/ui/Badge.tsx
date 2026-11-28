import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "verified" | "thrown" | "absent" | "neutral" | "danger";

const TONES: Record<BadgeTone, string> = {
  verified: "bg-verified-soft text-verified-ink",
  thrown: "bg-thrown-soft text-thrown-ink",
  absent: "bg-absent-soft text-absent",
  neutral: "bg-surface-2 text-ink-muted",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", icon, children, className }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums leading-4", TONES[tone], className)}>
      {icon}
      {children}
    </span>
  );
}
