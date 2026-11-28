import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 items-center px-4">
      <EmptyState
        kicker="404"
        title="That page doesn't exist"
        action={
          <Link href="/" className={buttonClasses("primary", "md")}>
            Back to Verbatim
          </Link>
        }
      >
        Check the address, or go back to the start.
      </EmptyState>
    </main>
  );
}
