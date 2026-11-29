import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInPrompt } from "@/components/account/SignInPrompt";
import { PageShell } from "@/components/site/PageShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser, serverSupabase } from "@/lib/supabase/server";
import { SettingsPanel } from "./SettingsPanel";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <PageShell>
      <h1 className="font-serif text-3xl font-medium sm:text-4xl">Settings</h1>
      <p className="mt-2 text-ink-muted">Your account, your data, and how to delete it.</p>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <Account />
        </Suspense>
      </div>
    </PageShell>
  );
}

async function Account() {
  if (!authConfigured()) return <SignInPrompt next="/settings" what="your settings" />;
  const user = await currentUser(await serverSupabase());
  if (!user) return <SignInPrompt next="/settings" what="your settings" />;
  return <SettingsPanel name={user.name} email={user.email} />;
}
