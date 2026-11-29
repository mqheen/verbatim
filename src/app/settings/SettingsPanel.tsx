"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { loadSaved } from "@/lib/saved-checklists";

const PHRASE = "delete my account";

export function SettingsPanel({ name, email }: { name: string; email: string | null }) {
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<"delete" | "import" | null>(null);

  async function importLocal() {
    const local = loadSaved();
    if (local.length === 0) return toast({ title: "Nothing to add", description: "This browser has no saved checklists.", tone: "info" });
    setBusy("import");
    const res = await fetch("/api/checklists", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ checklists: local }) });
    setBusy(null);
    toast(res.ok ? { title: "Checklists added", description: `${local.length} added to your account.`, tone: "success" } : { title: "Could not add them", description: (await res.json().catch(() => null))?.error, tone: "error" });
  }

  async function deleteAccount() {
    setBusy("delete");
    const res = await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: PHRASE }) });
    if (!res.ok) {
      setBusy(null);
      return toast({ title: "Nothing was deleted", description: (await res.json().catch(() => null))?.error, tone: "error" });
    }
    // The account is gone: a full load of the home page, signed out.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/?deleted=1");
  }

  const box = "border border-line bg-surface p-5";
  return (
    <div className="space-y-8">
      <section className={box} aria-labelledby="who">
        <h2 id="who" className="text-sm font-semibold">
          Account
        </h2>
        <p className="mt-2 text-sm">{name}</p>
        <p className="text-sm text-ink-muted">{email}</p>
        <p className="mt-3 text-xs text-ink-muted">Your name and email come from Google. Verbatim never asks Google for anything else.</p>
        <Button className="mt-3" size="sm" onClick={() => void importLocal()} disabled={busy !== null}>
          Add this browser&apos;s saved checklists
        </Button>
      </section>

      <section className={box} aria-labelledby="download">
        <h2 id="download" className="text-sm font-semibold">
          Download all my data
        </h2>
        <p className="mt-2 text-sm text-ink-muted">A zip with everything Verbatim holds for you: your saved checklists, reviews, questions and answers, usage records, and your uploaded PDFs. Share links are listed without their addresses.</p>
        <a href="/api/account/export" download className="mt-3 inline-flex h-8 items-center gap-1.5 border border-line-strong bg-surface px-2.5 text-xs font-medium hover:bg-surface-2">
          <Download className="h-3.5 w-3.5" aria-hidden /> Download my data
        </a>
      </section>

      <section className="border border-danger/50 bg-danger-soft p-5" aria-labelledby="delete">
        <h2 id="delete" className="text-sm font-semibold text-danger">
          Delete my account and all data
        </h2>
        <p className="mt-2 text-sm">
          This removes your stored PDFs, your reviews and answers, your saved checklists, your share links and your sign-in. It cannot be undone. Usage records stay as counts with your identity removed. See the{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            privacy page
          </Link>
          . Download your data first if you want a copy.
        </p>
        <label className="mt-3 block text-sm">
          Type <span className="font-mono">{PHRASE}</span> to confirm
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="mt-1 block h-9 w-full max-w-sm border border-line-strong bg-paper px-2.5 text-sm" />
        </label>
        <Button variant="danger" className="mt-3" disabled={typed !== PHRASE || busy !== null} onClick={() => void deleteAccount()}>
          {busy === "delete" ? "Deleting..." : "Delete my account and all data"}
        </Button>
      </section>
    </div>
  );
}
