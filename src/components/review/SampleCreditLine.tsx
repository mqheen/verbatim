import type { SampleCredit } from "@/lib/samples";

// The credit for a real, openly licensed sample: title, authors, source and license, with links.
// Shown wherever that sample appears, as its license asks.
export function SampleCreditLine({ credit, className = "" }: { credit: SampleCredit; className?: string }) {
  return (
    <p className={`text-xs leading-relaxed text-ink-muted ${className}`} data-credit>
      Paper: &ldquo;{credit.title}&rdquo; by {credit.authors} (
      <a href={credit.url} className="underline underline-offset-2 hover:text-ink">
        {credit.source}
      </a>
      ), used under{" "}
      <a href={credit.licenseUrl} className="underline underline-offset-2 hover:text-ink">
        {credit.license}
      </a>
      .
    </p>
  );
}
