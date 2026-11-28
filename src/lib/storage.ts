// Browser storage that never throws. Storage can be blocked (private windows,
// strict privacy settings, sandboxed iframes), so every read and write is
// wrapped, and the app must work when these return null or do nothing.

type Kind = "local" | "session";

function store(kind: Kind): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readString(key: string, kind: Kind = "local"): string | null {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeString(key: string, value: string | null, kind: Kind = "local"): void {
  try {
    const s = store(kind);
    if (!s) return;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    // ignore: storage is full or blocked
  }
}

// JSON values. `parse` validates what comes back; anything invalid reads as null.
export function readJson<T>(key: string, parse: (value: unknown) => T | null, kind: Kind = "local"): T | null {
  const raw = readString(key, kind);
  if (raw === null) return null;
  try {
    return parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown, kind: Kind = "local"): void {
  try {
    writeString(key, JSON.stringify(value), kind);
  } catch {
    // ignore: value could not be serialized
  }
}

export const KEYS = {
  theme: "verbatim-theme",
  hintDismissed: "verbatim-hint-cell-dismissed",
  savedChecklists: "verbatim-saved-checklists",
  skipNotFound: "verbatim-skip-not-found",
  replayed: "verbatim-replay-autoplayed", // sessionStorage
  hasSession: "verbatim-has-session", // "1" while a saved session exists (the session itself is in IndexedDB)
} as const;
