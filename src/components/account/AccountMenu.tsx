"use client";

import { ChevronDown, LogIn } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Popover } from "@/components/ui/Popover";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "./AuthProvider";

// Sign in, or the account menu: name, History, Usage, Settings, Sign out. It shows nothing at
// all when sign-in is not set up on this copy of the app.
export function AccountMenu() {
  const { configured, loading, user, isAdmin, signIn, signOut } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!configured || loading) return null;

  if (!user) {
    return (
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await signIn();
          if (!r.ok) {
            setBusy(false);
            toast({ title: "Could not sign in", description: r.message, tone: "error" });
          }
        }}
      >
        <LogIn className="h-3.5 w-3.5" aria-hidden /> Sign in
      </Button>
    );
  }

  const item = "block w-full px-2.5 py-1.5 text-left text-sm hover:bg-surface-2";
  return (
    <Popover
      label={
        <>
          <span className="max-w-28 truncate">{user.name}</span> <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </>
      }
      buttonProps={{ size: "sm", variant: "ghost", "aria-label": `Account menu for ${user.name}` }}
      panelClassName="w-52 p-1"
    >
      {(close) => (
        <nav aria-label="Account">
          <p className="truncate px-2.5 py-1.5 text-xs text-ink-muted">{user.email ?? user.name}</p>
          <Link href="/history" className={item} onClick={close}>
            History
          </Link>
          <Link href="/usage" className={item} onClick={close}>
            Usage
          </Link>
          <Link href="/settings" className={item} onClick={close}>
            Settings
          </Link>
          {isAdmin && (
            <Link href="/admin" className={item} onClick={close}>
              Owner dashboard
            </Link>
          )}
          <button type="button" className={item} onClick={() => void signOut()}>
            Sign out
          </button>
        </nav>
      )}
    </Popover>
  );
}
