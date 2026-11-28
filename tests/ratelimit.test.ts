import { test } from "node:test";
import assert from "node:assert/strict";
import { clientIp, isDemo, limitConfig, limitMessage, RateLimiter } from "../src/lib/ratelimit";

const MIN = 60_000;
function limiter(cfg = { perIp: 2, windowMs: 10 * MIN, dailyCap: 5 }, start = Date.UTC(2026, 0, 1, 12)) {
  const clock = { t: start };
  return { clock, rl: new RateLimiter(cfg, () => clock.t) };
}

test("an IP gets its allowance, then is refused with a wait time", () => {
  const { rl, clock } = limiter();
  assert.deepEqual(rl.check("a"), { ok: true });
  clock.t += MIN;
  assert.deepEqual(rl.check("a"), { ok: true });
  clock.t += MIN;
  assert.deepEqual(rl.check("a"), { ok: false, reason: "ip", retryAfterSec: 8 * 60 });
  assert.deepEqual(rl.check("b"), { ok: true });
});

test("the allowance comes back as the window slides", () => {
  const { rl, clock } = limiter();
  rl.check("a");
  clock.t += 5 * MIN;
  rl.check("a");
  clock.t += 5 * MIN; // the first hit is now exactly one window old
  assert.deepEqual(rl.check("a"), { ok: true });
  assert.equal(rl.check("a").ok, false);
});

test("the daily cap covers everyone, and resets on the next UTC day", () => {
  const { rl, clock } = limiter({ perIp: 100, windowMs: 10 * MIN, dailyCap: 3 }, Date.UTC(2026, 0, 1, 23, 0));
  assert.equal(rl.check("a").ok, true);
  assert.equal(rl.check("b").ok, true);
  assert.equal(rl.check("c").ok, true);
  const r = rl.check("d");
  assert.deepEqual(r, { ok: false, reason: "daily", retryAfterSec: 3600 });
  clock.t = Date.UTC(2026, 0, 2, 0, 0, 1);
  assert.equal(rl.check("d").ok, true);
});

test("a refused request uses up nothing, so one IP can't burn the daily cap", () => {
  const { rl } = limiter({ perIp: 1, windowMs: 10 * MIN, dailyCap: 2 });
  assert.equal(rl.check("a").ok, true);
  for (let i = 0; i < 20; i++) assert.equal(rl.check("a").ok, false);
  assert.equal(rl.check("b").ok, true); // the second and last slot of the day is still free
  assert.equal(rl.check("c").ok, false);
});

test("memory stays bounded when many IPs show up", () => {
  const { rl, clock } = limiter({ perIp: 1, windowMs: MIN, dailyCap: 1_000_000 });
  for (let i = 0; i < 5100; i++) rl.check(`ip${i}`);
  clock.t += 2 * MIN;
  rl.check("fresh");
  assert.ok((rl as unknown as { hits: Map<string, number[]> }).hits.size <= 5001);
});

test("configuration comes from env, with safe defaults for bad values", () => {
  assert.deepEqual(limitConfig({}), { perIp: 6, windowMs: 60 * MIN, dailyCap: 100 });
  assert.deepEqual(limitConfig({ VERBATIM_RATE_PER_IP: "2", VERBATIM_RATE_WINDOW_MIN: "5", VERBATIM_DAILY_CAP: "10" }), { perIp: 2, windowMs: 5 * MIN, dailyCap: 10 });
  assert.deepEqual(limitConfig({ VERBATIM_RATE_PER_IP: "-1", VERBATIM_DAILY_CAP: "lots", VERBATIM_RATE_WINDOW_MIN: "0" }), { perIp: 6, windowMs: 60 * MIN, dailyCap: 100 });
  assert.equal(isDemo({ VERBATIM_DEMO: "1" }), true);
  assert.equal(isDemo({ VERBATIM_DEMO: "true" }), false);
  assert.equal(isDemo({}), false);
});

test("the client address comes from the proxy header, else one shared bucket", () => {
  const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
  assert.equal(clientIp(h({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })), "1.2.3.4");
  assert.equal(clientIp(h({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
  assert.equal(clientIp(h({})), "unknown");
});

test("messages are plain and have no em dashes", () => {
  const m1 = limitMessage({ ok: false, reason: "daily", retryAfterSec: 10 });
  const m2 = limitMessage({ ok: false, reason: "ip", retryAfterSec: 600 });
  assert.ok(![m1, m2].some((m) => m.includes("—")));
  assert.match(m2, /10 minutes/);
});
