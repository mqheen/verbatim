"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Wordmark } from "@/components/ui/Wordmark";

// The sticky top bar. `status` and `help` slots are filled by the review page.
export function AppHeader({ status, help }: { status?: ReactNode; help?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur supports-[backdrop-filter]:bg-paper/75 print:hidden">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Verbatim home" className="rounded-md">
          <Wordmark size="sm" />
        </Link>
        <div className="ml-2 min-w-0 flex-1">{status}</div>
        <nav aria-label="Main" className="flex items-center gap-1">
          <Link href="/how-it-works" className="hidden rounded-md px-2.5 py-1.5 text-sm text-ink-muted hover:bg-surface-2 hover:text-ink sm:block">
            How it works
          </Link>
          <Link href="/eval" className="hidden rounded-md px-2.5 py-1.5 text-sm text-ink-muted hover:bg-surface-2 hover:text-ink sm:block">
            Eval
          </Link>
          {help}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
