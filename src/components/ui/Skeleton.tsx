import { cn } from "./cn";

// A placeholder block. The shimmer only runs when motion is allowed.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "rounded-md bg-surface-2 bg-[linear-gradient(90deg,transparent,var(--surface-3),transparent)] bg-[length:200%_100%] motion-safe:animate-[shimmer_1.6s_linear_infinite]",
        className,
      )}
    />
  );
}
