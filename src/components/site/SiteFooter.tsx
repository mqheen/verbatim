import Link from "next/link";

// Small links at the bottom of the content pages and the landing page.
export function SiteFooter() {
  return (
    <footer className="border-t border-line px-4 py-6 text-sm text-ink-muted print:hidden sm:px-6">
      <nav aria-label="Footer" className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-5 gap-y-1">
        <Link href="/privacy" className="underline-offset-4 hover:text-ink hover:underline">
          Privacy
        </Link>
        <Link href="/how-it-works" className="underline-offset-4 hover:text-ink hover:underline">
          How it works
        </Link>
        <Link href="/eval" className="underline-offset-4 hover:text-ink hover:underline">
          Accuracy
        </Link>
        <span className="ml-auto">Not legal advice. Read the quoted passage yourself.</span>
      </nav>
    </footer>
  );
}
