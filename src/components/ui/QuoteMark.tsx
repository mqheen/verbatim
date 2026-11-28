import { cn } from "./cn";

// The Verbatim motif: a stylized opening quotation mark.
export function QuoteMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 40 30" className={cn("shrink-0", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} fill="currentColor">
      {title && <title>{title}</title>}
      <path d="M1 26.5C1 15.3 6.6 7.1 16.6 2.7l2 3.6c-5.6 2.8-8.6 6.6-9.2 10.6a7.6 7.6 0 1 1-8.4 9.6z" />
      <path d="M21 26.5c0-11.2 5.6-19.4 15.6-23.8l2 3.6c-5.6 2.8-8.6 6.6-9.2 10.6a7.6 7.6 0 1 1-8.4 9.6z" />
    </svg>
  );
}
