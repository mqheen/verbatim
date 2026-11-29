"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { loadSaved } from "@/lib/saved-checklists";
import { readString, writeString } from "@/lib/storage";
import { useAuth } from "./AuthProvider";

const MESSAGES: Record<string, { title: string; description: string; tone: "info" | "error" }> = {
  cancelled: { title: "Sign-in cancelled", description: "You closed the Google window. You can try again whenever you like.", tone: "info" },
  failed: { title: "Could not sign you in", description: "Google sign-in did not finish. Try again.", tone: "error" },
  unavailable: { title: "Sign-in is not available", description: "Accounts are not set up on this copy of the app.", tone: "error" },
};

// Two small things that happen around sign-in:
//  1. If sign-in sent you back with a problem (cancelled, failed), say so.
//  2. The first time someone signs in on a browser that has saved checklists, offer to add them
//     to the account. It asks once per account per browser.
export function AuthEffects() {
  const toast = useToast();
  const { user } = useAuth();

  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("auth");
    const deleted = url.searchParams.get("deleted");
    if (!code && !deleted) return;
    url.searchParams.delete("auth");
    url.searchParams.delete("deleted");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (deleted) toast({ title: "Your account was deleted", description: "Your reviews, PDFs, checklists and share links were removed.", tone: "success", durationMs: 9000 });
    const m = code ? MESSAGES[code] : undefined;
    if (m) toast({ ...m, durationMs: 9000 });
  }, [toast]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const key = `verbatim-checklists-offered-${userId}`;
    if (readString(key)) return;
    const local = loadSaved();
    if (local.length === 0) return;
    writeString(key, "1");
    toast({
      title: `Add your ${local.length} saved checklist${local.length === 1 ? "" : "s"} to your account?`,
      description: "They are saved in this browser only. Adding them lets you use them on any device.",
      tone: "info",
      durationMs: 15000,
      action: {
        label: "Add them",
        onClick: async () => {
          const res = await fetch("/api/checklists", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ checklists: local }) });
          toast(res.ok ? { title: "Checklists added", description: "They now follow your account.", tone: "success" } : { title: "Could not add them", description: "Try again from Settings.", tone: "error" });
        },
      },
    });
  }, [userId, toast]);

  return null;
}
