"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/account/AuthProvider";
import { removeSaved, upsertSaved } from "@/lib/checklist-io";
import { loadSaved, storeSaved } from "@/lib/saved-checklists";
import type { Checklist } from "@/lib/types";

// Saved checklists. Signed in, they live in the account and follow you to any device. Signed
// out, they live in this browser, as before.
const EMPTY: Checklist[] = [];
let localCache: Checklist[] | null = null;
const listeners = new Set<() => void>();
const getLocal = () => (localCache ??= loadSaved());
function setLocal(next: Checklist[]) {
  localCache = next;
  storeSaved(next);
  listeners.forEach((l) => l());
}

interface Row {
  id: string;
  name: string;
  description: string;
  items: Checklist["items"];
}

export function useSavedChecklists() {
  const { user } = useAuth();
  const local = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getLocal,
    () => EMPTY,
  );
  const [rows, setRows] = useState<Row[]>([]);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/checklists");
    if (res.ok) setRows((await res.json()).checklists);
  }, []);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let off = false;
    fetch("/api/checklists")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!off && d) setRows(d.checklists);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [userId]);

  const account: Checklist[] = rows.map((r) => ({ id: "custom", name: r.name, description: r.description, items: r.items }));

  async function save(checklist: Checklist): Promise<boolean> {
    if (!user) {
      setLocal(upsertSaved(getLocal(), checklist));
      return true;
    }
    const res = await fetch("/api/checklists", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ checklist }) });
    if (res.ok) await refresh();
    return res.ok;
  }

  async function remove(name: string): Promise<boolean> {
    if (!user) {
      setLocal(removeSaved(getLocal(), name));
      return true;
    }
    const row = rows.find((r) => r.name === name);
    if (!row) return false;
    const res = await fetch(`/api/checklists?id=${row.id}`, { method: "DELETE" });
    if (res.ok) await refresh();
    return res.ok;
  }

  return { saved: user ? account : local, save, remove, where: user ? ("your account" as const) : ("this browser" as const) };
}
