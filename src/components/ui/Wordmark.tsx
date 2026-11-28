import { cn } from "./cn";
import { QuoteMark } from "./QuoteMark";

export function Wordmark({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const text = { sm: "text-xl", md: "text-2xl", lg: "text-4xl sm:text-5xl" }[size];
  const mark = { sm: "h-3.5", md: "h-4", lg: "h-7 sm:h-8" }[size];
  return (
    <span className={cn("inline-flex items-start gap-1 font-serif font-semibold tracking-tight text-ink", text, className)}>
      <QuoteMark className={cn("mt-[0.12em] w-auto text-verified", mark)} />
      <span style={{ fontVariationSettings: '"SOFT" 50, "opsz" 72' }}>Verbatim</span>
    </span>
  );
}
