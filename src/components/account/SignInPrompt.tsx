"use client";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "./AuthProvider";

// What a signed-in page shows to someone who is not signed in.
export function SignInPrompt({ next, what }: { next: string; what: string }) {
  const { signIn, configured } = useAuth();
  const toast = useToast();
  return (
    <EmptyState
      kicker="Sign in"
      title={`Sign in to see ${what}`}
      action={
        configured ? (
          <Button
            variant="primary"
            onClick={async () => {
              const r = await signIn(next);
              if (!r.ok) toast({ title: "Could not sign in", description: r.message, tone: "error" });
            }}
          >
            Sign in with Google
          </Button>
        ) : undefined
      }
    >
      {configured ? "Your reviews, usage and settings follow your account. The samples on the home page work without one." : "Accounts are not set up on this copy of the app."}
    </EmptyState>
  );
}
