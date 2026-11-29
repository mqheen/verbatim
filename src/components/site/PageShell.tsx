import type { ReactNode } from "react";
import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "./SiteFooter";

// The frame for the content pages (How it works, Accuracy): the shared header and
// a reading-width column.
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-10 pb-20 sm:px-6">{children}</main>
      <SiteFooter />
    </>
  );
}
