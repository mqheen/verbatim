import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { SignInPrompt } from "@/components/account/SignInPrompt";
import { AppHeader } from "@/components/AppHeader";
import ReviewApp from "@/components/ReviewApp";
import { Skeleton } from "@/components/ui/Skeleton";
import { loadWorkspace } from "@/lib/history-data";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser, serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Saved review" };

// A saved review: the whole workspace again, with the PDFs.
export default function SavedReviewPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <>
          <AppHeader />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8">
            <Skeleton className="h-64 w-full" />
          </main>
        </>
      }
    >
      <Loaded params={params} />
    </Suspense>
  );
}

async function Loaded({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const signedOut = (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-12">
        <SignInPrompt next={`/history/${id}`} what="this review" />
      </main>
    </>
  );
  if (!authConfigured()) return signedOut;
  const supabase = await serverSupabase();
  if (!(await currentUser(supabase))) return signedOut;
  // Someone else's review looks exactly like one that does not exist.
  const workspace = await loadWorkspace(supabase, id);
  if (!workspace) notFound();
  return <ReviewApp saved={workspace} />;
}
