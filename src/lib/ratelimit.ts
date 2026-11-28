// Limits for the public demo (VERBATIM_DEMO=1), so a deployed copy with a real
// API key can't be used to run up a bill. Two limits:
//   1. per IP: at most `perIp` reviews in any `windowMs` window (sliding)
//   2. a daily cap on all reviews together, counted per UTC day
//
// LIMITS OF THIS APPROACH: the counters live in this server process's memory.
//  - On serverless hosting, every instance has its own counters and instances
//    start and stop, so the real total can exceed these numbers (by roughly the
//    number of live instances). For a hard cap, also set a spend limit in the
//    Anthropic console, or move the counters to a shared store.
//  - A restart resets the counters.
//  - The IP comes from a request header (see clientIp). It is only as honest as
//    the proxy in front of the app. Behind a platform that sets
//    x-forwarded-for itself (such as Vercel) that is fine.
// The clock is injectable so the logic can be tested without waiting.

export interface LimitConfig {
  perIp: number;
  windowMs: number;
  dailyCap: number;
}

export type LimitResult = { ok: true } | { ok: false; reason: "ip" | "daily"; retryAfterSec: number };

const MAX_TRACKED_IPS = 5000; // old entries are dropped past this, to bound memory

export class RateLimiter {
  private hits = new Map<string, number[]>();
  private day = "";
  private dayCount = 0;

  constructor(
    private cfg: LimitConfig,
    private now: () => number = Date.now,
  ) {}

  // Ask to start one review for this IP. A refused request uses up nothing, so
  // one abusive IP can't burn the daily cap for everyone.
  check(ip: string): LimitResult {
    const t = this.now();
    const day = new Date(t).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.dayCount = 0;
    }
    if (this.dayCount >= this.cfg.dailyCap) {
      const midnight = Date.parse(day + "T00:00:00Z") + 24 * 60 * 60 * 1000;
      return { ok: false, reason: "daily", retryAfterSec: Math.max(1, Math.ceil((midnight - t) / 1000)) };
    }
    const recent = (this.hits.get(ip) ?? []).filter((x) => t - x < this.cfg.windowMs);
    if (recent.length >= this.cfg.perIp) {
      this.hits.set(ip, recent);
      return { ok: false, reason: "ip", retryAfterSec: Math.max(1, Math.ceil((recent[0] + this.cfg.windowMs - t) / 1000)) };
    }
    recent.push(t);
    this.hits.set(ip, recent);
    this.dayCount++;
    if (this.hits.size > MAX_TRACKED_IPS) this.prune(t);
    return { ok: true };
  }

  private prune(t: number) {
    for (const [ip, list] of this.hits) if (list.every((x) => t - x >= this.cfg.windowMs)) this.hits.delete(ip);
  }
}

// --- configuration from environment variables ---------------------------------

type Env = Record<string, string | undefined>;

export const isDemo = (env: Env) => env.VERBATIM_DEMO === "1";

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

// Defaults are deliberately small. Raise them with the variables in .env.example.
export function limitConfig(env: Env): LimitConfig {
  return {
    perIp: positiveInt(env.VERBATIM_RATE_PER_IP, 6),
    windowMs: positiveInt(env.VERBATIM_RATE_WINDOW_MIN, 60) * 60_000,
    dailyCap: positiveInt(env.VERBATIM_DAILY_CAP, 100),
  };
}

// The client's address: the first entry of x-forwarded-for, else x-real-ip,
// else one shared bucket called "unknown" (which is stricter, not looser).
export function clientIp(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

export function limitMessage(r: Extract<LimitResult, { ok: false }>): string {
  return r.reason === "daily"
    ? "This demo has reached its limit for today. Try again tomorrow, or run Verbatim yourself (see the README)."
    : `You have used your reviews for now. Try again in about ${Math.max(1, Math.ceil(r.retryAfterSec / 60))} minute${r.retryAfterSec > 60 ? "s" : ""}.`;
}
