"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Wordmark } from "@/components/ui/Wordmark";

// The sticky top bar. `status` and `help` slots are filled by the review page.
export function AppHeader({
  status,
  help,
  quiet = false,
  onHome,
  newReview,
}: {
  status?: ReactNode;
  help?: ReactNode;
  quiet?: boolean;
  onHome?: (e: MouseEvent<HTMLAnchorElement>) => void; // the logo: on the results screen it starts a new review
  newReview?: ReactNode; // the "New review" action, shown when there are results
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper print:hidden">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Verbatim home" className="outline-offset-4" onClick={onHome}>
          <Wordmark size="sm" />
        </Link>
        <div className="ml-2 min-w-0 flex-1">{status}</div>
        <nav aria-label="Main" className="flex items-center gap-1">
          {newReview}
          <Link href="/how-it-works" className={`hidden px-2.5 py-1.5 text-sm text-ink-muted hover:bg-surface-2 hover:text-ink ${quiet ? "" : "sm:block"}`}>
            How it works
          </Link>
          <Link href="/eval" className={`hidden px-2.5 py-1.5 text-sm text-ink-muted hover:bg-surface-2 hover:text-ink ${quiet ? "" : "sm:block"}`}>
            Accuracy
          </Link>
          {help}
          <ThemeToggle />
          <AccountMenu />
        </nav>
      </div>
    </header>
  );
}
