// Rate limits for signed-in actions, on top of the daily document quota (which lives in the
// database and is what protects the API bill). These protect the server itself: a person, or a
// script with a stolen session, cannot hammer uploads, saves or exports.
//
// The counters are in this server process's memory, so on serverless hosting each instance has
// its own (see ratelimit.ts for the same caveat). They are a second guard, not the money guard.

export type ActionKind = "upload" | "write" | "export";

interface Rule {
  limit: number;
  windowMs: number;
}

const MIN = 60_000;

export interface ActionRules {
  /** Per signed-in user. */
  user: Record<ActionKind, Rule>;
  /** Per client address, for uploads (the expensive kind). */
  ipUpload: Rule;
}

type Env = Record<string, string | undefined>;

function positiveInt(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function actionRules(env: Env): ActionRules {
  return {
    user: {
      upload: { limit: 60, windowMs: 10 * MIN },
      write: { limit: 60, windowMs: MIN },
      export: { limit: 5, windowMs: 60 * MIN },
    },
    ipUpload: { limit: positiveInt(env.VERBATIM_UPLOAD_PER_IP, 200), windowMs: 10 * MIN },
  };
}

export type ActionResult = { ok: true } | { ok: false; retryAfterSec: number };

const MAX_KEYS = 10_000; // old keys are dropped past this, to bound memory

export class SlidingWindow {
  private hits = new Map<string, number[]>();
  constructor(
    private rule: Rule,
    private now: () => number = Date.now,
  ) {}

  /** Counts one action for this key, or says how long to wait. A refused action counts for nothing. */
  check(key: string): ActionResult {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((x) => t - x < this.rule.windowMs);
    if (recent.length >= this.rule.limit) {
      this.hits.set(key, recent);
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + this.rule.windowMs - t) / 1000)) };
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > MAX_KEYS) {
      for (const [k, list] of this.hits) if (list.every((x) => t - x >= this.rule.windowMs)) this.hits.delete(k);
    }
    return { ok: true };
  }
}

// One set of windows per server process, kept on globalThis so a dev-server reload does not reset them.
const g = globalThis as unknown as { __verbatimWindows?: Map<string, SlidingWindow> };

function windowFor(name: string, rule: Rule): SlidingWindow {
  const all = (g.__verbatimWindows ??= new Map());
  let w = all.get(name);
  if (!w) all.set(name, (w = new SlidingWindow(rule)));
  return w;
}

/** Checks the per-user limit for an action. */
export function checkUserAction(kind: ActionKind, userId: string, env: Env = process.env): ActionResult {
  const rule = actionRules(env).user[kind];
  return windowFor(`user:${kind}`, rule).check(userId);
}

/** Checks the per-address limit for uploads. */
export function checkIpUpload(ip: string, env: Env = process.env): ActionResult {
  return windowFor("ip:upload", actionRules(env).ipUpload).check(ip);
}

export function waitMessage(retryAfterSec: number): string {
  const min = Math.ceil(retryAfterSec / 60);
  return retryAfterSec <= 60 ? "You are going too fast. Wait a moment and try again." : `You are going too fast. Try again in about ${min} minutes.`;
}
