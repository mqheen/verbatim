import { cn } from "./cn";

// The mark is a page with a highlighted line in its margin, the same device the
// viewer uses for a verified quote. The word is set wide and tight.
export function WordmarkGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("shrink-0", className)} aria-hidden fill="none">
      <rect x="1.5" y="1.5" width="21" height="21" stroke="currentColor" strokeWidth="1.6" />
      <rect x="1.5" y="8.5" width="5.5" height="7" fill="var(--verified)" />
      <path d="M11 9h8M11 12h8M11 15h5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function Wordmark({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const text = { sm: "text-[17px]", md: "text-xl", lg: "text-3xl" }[size];
  const mark = { sm: "h-5 w-5", md: "h-6 w-6", lg: "h-9 w-9" }[size];
  return (
    <span className={cn("inline-flex items-center gap-2 font-serif font-semibold text-ink", text, className)}>
      <WordmarkGlyph className={cn(mark, "text-ink")} />
      <span style={{ fontStretch: "118%", letterSpacing: "-0.02em" }}>Verbatim</span>
    </span>
  );
}
