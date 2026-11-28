import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInPrompt } from "@/components/account/SignInPrompt";
import { PageShell } from "@/components/site/PageShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { listReviews } from "@/lib/history-data";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser, serverSupabase } from "@/lib/supabase/server";
import { HistoryList } from "./HistoryList";

export const metadata: Metadata = { title: "History" };

// The signed-in user's saved reviews. Reading the session happens at request time, so it sits
// behind Suspense; the page frame is static.
export default function HistoryPage() {
  return (
    <PageShell>
      <h1 className="font-serif text-3xl font-medium sm:text-4xl">History</h1>
      <p className="mt-2 text-ink-muted">Your past reviews. Open one to see its answers and the PDF again.</p>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
          <Reviews />
        </Suspense>
      </div>
    </PageShell>
  );
}

async function Reviews() {
  if (!authConfigured()) return <SignInPrompt next="/history" what="your history" />;
  const supabase = await serverSupabase();
  const user = await currentUser(supabase);
  if (!user) return <SignInPrompt next="/history" what="your history" />;
  return <HistoryList initial={await listReviews(supabase)} />;
}
