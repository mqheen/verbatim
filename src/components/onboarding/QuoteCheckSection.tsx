import { LiveCheck } from "./LiveCheck";

// The working quote check, in its own section below the preview. LiveCheck is unchanged.
export function QuoteCheckSection() {
  return (
    <section aria-labelledby="quote-check-title" className="mt-14 sm:mt-20" data-quote-check-section>
      <h2 id="quote-check-title" className="font-serif text-2xl font-medium text-ink sm:text-3xl">
        Check a quote yourself
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">The same check the app runs on every answer. Try a real quote, one with a number changed, or one with different capitals, and see what it decides.</p>
      <div className="mt-6 max-w-3xl">
        <LiveCheck />
      </div>
    </section>
  );
}
