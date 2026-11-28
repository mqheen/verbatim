"use client";

import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

// Shown if something throws while a page renders. Nothing here is sent anywhere.
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 items-center px-4">
      <EmptyState
        kicker="Error"
        title="Something went wrong"
        action={
          <button type="button" className={buttonClasses("primary", "md")} onClick={reset}>
            Try again
          </button>
        }
      >
        The page hit an unexpected problem. Your documents were not saved anywhere. Try again, or reload the page.
      </EmptyState>
    </main>
  );
}
