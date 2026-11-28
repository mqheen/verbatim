import { cn } from "./cn";

// The crawler for the quote check replay: a small spider drawn with currentColor.
export function Spider({ walking = false, className }: { walking?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-6 w-6", walking && "spider-walking", className)} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden>
      <g className="spider-legs">
        <path d="M9.5 10 4 6.5 2 8M9.5 12 3 12M9.5 14 4 17.5 2.5 20M10.5 16 8 21.5" />
        <path d="M14.5 10 20 6.5 22 8M14.5 12 21 12M14.5 14 20 17.5 21.5 20M13.5 16 16 21.5" />
      </g>
      <ellipse cx="12" cy="14" rx="3" ry="3.6" fill="currentColor" />
      <circle cx="12" cy="9.6" r="2" fill="currentColor" />
    </svg>
  );
}
