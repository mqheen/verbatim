"use client";

import { Copy } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { copyText } from "@/lib/clipboard";
import { linkStatus, shareUrl } from "@/lib/share";

interface Link {
  token: string;
  include_pdf: boolean;
  show_owner: boolean;
  created_at: string;
  expires_at: string | null;
  revoked_at: string | null;
}

// Make, copy and revoke read-only links to a saved review. The PDF and your name are separate
// opt-ins and are off by default.
export function ShareDialog({ open, onClose, reviewId }: { open: boolean; onClose: () => void; reviewId: string }) {
  const toast = useToast();
  const [links, setLinks] = useState<Link[]>([]);
  const [includePdf, setIncludePdf] = useState(false);
  const [showOwner, setShowOwner] = useState(false);
  const [days, setDays] = useState<"never" | "7" | "30" | "90">("30");
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState(() => new Date(0)); // the time the links were read, for working out expired

  const load = useCallback(async () => {
    const res = await fetch(`/api/shares?reviewId=${reviewId}`);
    if (res.ok) {
      setLinks((await res.json()).links);
      setLoadedAt(new Date());
    }
  }, [reviewId]);
  useEffect(() => {
    if (!open) return;
    let off = false;
    fetch(`/api/shares?reviewId=${reviewId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!off && d) {
          setLinks(d.links);
          setLoadedAt(new Date());
        }
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [open, reviewId]);

  async function create() {
    setBusy(true);
    const res = await fetch("/api/shares", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reviewId, includePdf, showOwner, expiresInDays: days === "never" ? null : Number(days) }),
    });
    setBusy(false);
    if (!res.ok) return toast({ title: "Could not make a link", description: (await res.json().catch(() => null))?.error, tone: "error" });
    const { token } = await res.json();
    const ok = await copyText(shareUrl(window.location.origin, token));
    toast({ title: ok ? "Link made and copied" : "Link made", description: "Anyone with it can read this review until you revoke it.", tone: "success" });
    void load();
  }

  async function revoke(token: string) {
    const res = await fetch(`/api/shares?token=${encodeURIComponent(token)}`, { method: "DELETE" });
    if (!res.ok) return toast({ title: "Could not revoke the link", tone: "error" });
    toast({ title: "Link revoked", description: "It no longer works.", tone: "success" });
    void load();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Share this review" description="A read-only link to the questions, answers and verified quotes with page numbers." className="w-[min(94vw,40rem)]">
      <fieldset className="space-y-2 text-sm">
        <legend className="sr-only">What to include</legend>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={includePdf} onChange={(e) => setIncludePdf(e.target.checked)} />
          <span>
            Include the PDF itself
            <span className="block text-xs text-ink-muted">Off by default. Anyone with the link could open and download your document.</span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={showOwner} onChange={(e) => setShowOwner(e.target.checked)} />
          <span>
            Show my name
            <span className="block text-xs text-ink-muted">Off by default. Otherwise the page does not say who shared it.</span>
          </span>
        </label>
        <label className="flex items-center gap-2">
          Link works for
          <select value={days} onChange={(e) => setDays(e.target.value as typeof days)} className="h-8 border border-line-strong bg-surface px-2 text-sm">
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="never">until I revoke it</option>
          </select>
        </label>
      </fieldset>
      <Button variant="primary" className="mt-4" onClick={() => void create()} disabled={busy}>
        Make a link and copy it
      </Button>

      <h3 className="mt-6 text-sm font-semibold">Your links for this review</h3>
      {links.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">None yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line border border-line">
          {links.map((l) => {
            const status = linkStatus(l, loadedAt);
            return (
              <li key={l.token} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm" data-link-status={status}>
                <span className="font-mono text-xs text-ink-muted">…{l.token.slice(-6)}</span>
                <span className={status === "active" ? "text-verified-ink" : "text-ink-muted"}>{status === "active" ? "Active" : status === "revoked" ? "Revoked" : "Expired"}</span>
                <span className="text-xs text-ink-muted">
                  {l.include_pdf ? "with PDF" : "no PDF"} · {l.show_owner ? "named" : "anonymous"}
                  {l.expires_at ? ` · ends ${l.expires_at.slice(0, 10)}` : ""}
                </span>
                <span className="ml-auto flex gap-1">
                  {status === "active" && (
                    <>
                      <Button size="sm" onClick={async () => toast({ title: (await copyText(shareUrl(window.location.origin, l.token))) ? "Link copied" : "Could not copy", tone: "success" })} aria-label="Copy this link">
                        <Copy className="h-3.5 w-3.5" aria-hidden /> Copy
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void revoke(l.token)}>
                        Revoke
                      </Button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
