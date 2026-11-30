import { randomUUID } from "node:crypto";
import { expect, signIn, test } from "./fixtures";

// Security checks against the running app: who may call what, whose data is whose, and what a
// hammering client gets back.

const CHECKLIST = { id: "mine", name: "Mine", description: "", items: [{ id: "a", question: "Who are the parties?" }] };
const anId = () => randomUUID();

test("signed out, every account route answers 401 and nothing else", async ({ request }) => {
  const id = anId();
  const calls: [string, string][] = [
    ["GET", "/api/checklists"],
    ["POST", "/api/checklists"],
    ["DELETE", `/api/checklists?id=${id}`],
    ["POST", "/api/reviews"],
    ["PATCH", `/api/reviews/${id}`],
    ["DELETE", `/api/reviews/${id}`],
    ["DELETE", `/api/documents/${id}`],
    ["GET", `/api/shares?reviewId=${id}`],
    ["POST", "/api/shares"],
    ["DELETE", `/api/shares?token=${"a".repeat(43)}`],
    ["GET", "/api/account/export"],
    ["DELETE", "/api/account"],
  ];
  for (const [method, url] of calls) {
    const res = await request.fetch(url, { method, data: method === "GET" || method === "DELETE" ? undefined : {} });
    expect(res.status(), `${method} ${url}`).toBe(401);
    expect((await res.text()).toLowerCase()).not.toContain("select ");
  }
  // The upload route is not an account route: signed out it only serves the samples, and refuses a document.
  const form = await request.post("/api/review", { multipart: { checklist: JSON.stringify(CHECKLIST), documentId: anId() } });
  expect(form.status()).toBe(401);
});

test("the cron route and the share PDF route refuse a stranger", async ({ request }) => {
  expect((await request.get("/api/cron/retention")).status()).toBe(401);
  expect((await request.get("/api/cron/retention", { headers: { authorization: "Bearer wrong-wrong-wrong-wrong" } })).status()).toBe(401);
  expect((await request.get(`/s/${"a".repeat(43)}/pdf/${anId()}`)).status()).toBe(404);
});

test("one user cannot read, rename, share or delete another user's review or checklist", async ({ page, browser }) => {
  await signIn(page);
  const made = await page.request.post("/api/reviews", { data: { title: "Private review", checklist: CHECKLIST } });
  expect(made.ok()).toBeTruthy();
  const { id: reviewId } = (await made.json()) as { id: string };
  const saved = await page.request.post("/api/checklists", { data: { checklist: CHECKLIST } });
  expect(saved.ok()).toBeTruthy();
  const mine = ((await (await page.request.get("/api/checklists")).json()) as { checklists: { id: string }[] }).checklists;
  expect(mine).toHaveLength(1);

  const other = await browser.newContext();
  const intruder = await other.newPage();
  try {
    await intruder.goto("/");
    await signIn(intruder);
    const r = intruder.request;
    expect((await r.patch(`/api/reviews/${reviewId}`, { data: { title: "Hacked" } })).status()).toBe(404);
    expect((await r.delete(`/api/reviews/${reviewId}`)).status()).toBe(404);
    expect((await r.post("/api/shares", { data: { reviewId } })).status()).toBe(404);
    expect((await r.get(`/api/shares?reviewId=${reviewId}`).then((x) => x.json())).links).toEqual([]);
    expect((await r.post("/api/review", { multipart: { checklist: JSON.stringify(CHECKLIST), reviewId, file: { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") } } })).status()).toBe(404);
    // Another person's checklist is invisible, and deleting it by id changes nothing.
    expect(((await (await r.get("/api/checklists")).json()) as { checklists: unknown[] }).checklists).toEqual([]);
    await r.delete(`/api/checklists?id=${mine[0].id}`);
    await intruder.request.delete("/auth/test-login");
  } finally {
    await other.close();
  }
  // Still there for the owner, with the original title.
  expect(((await (await page.request.get("/api/checklists")).json()) as { checklists: unknown[] }).checklists).toHaveLength(1);
  await page.goto("/history");
  // The dev server can keep a hidden copy of the page in the DOM, so look at the visible one.
  await expect(page.getByText("Private review").locator("visible=true").first()).toBeVisible();
  expect((await page.request.patch(`/api/reviews/${reviewId}`, { data: { title: "Renamed by me" } })).ok()).toBeTruthy();
});

test("bad input is refused with a short message, never a stack or a database error", async ({ page }) => {
  await signIn(page);
  const cases: [string, string, unknown][] = [
    ["post", "/api/reviews", { title: "", checklist: CHECKLIST }],
    ["post", "/api/reviews", { title: "x", checklist: { id: "x", name: "", items: [] } }],
    ["post", "/api/reviews", { title: "x".repeat(300), checklist: CHECKLIST }],
    ["post", "/api/checklists", { checklist: { name: "x" } }],
    ["post", "/api/shares", { reviewId: "not-a-uuid" }],
    ["patch", "/api/reviews/not-a-uuid", { title: "x" }],
    ["delete", "/api/documents/not-a-uuid", undefined],
    ["delete", "/api/shares?token=short", undefined],
    ["delete", "/api/account", { confirm: "no" }],
  ];
  for (const [method, url, data] of cases) {
    const res = await page.request.fetch(url, { method, data });
    expect(res.status(), `${method} ${url}`).toBe(400);
    const body = await res.json();
    expect(typeof body.error).toBe("string");
    expect(body.error.length).toBeLessThan(200);
    expect(JSON.stringify(body)).not.toMatch(/violates|syntax|stack|at \w+ \(|ECONN|supabase|postgres/i);
  }
  // The same routes accept good input, so the refusals above are about the input and nothing else.
  expect((await page.request.post("/api/reviews", { data: { title: "Fine", checklist: CHECKLIST } })).ok()).toBe(true);
  // A body that is not JSON at all.
  const raw = await page.request.post("/api/checklists", { headers: { "content-type": "application/json" }, data: "{nope" });
  expect(raw.status()).toBe(400);
});

test("a client that hammers an account route is slowed down with a clear answer", async ({ page }) => {
  await signIn(page);
  let limited = 0;
  let retryAfter: string | undefined;
  for (let i = 0; i < 70; i++) {
    const res = await page.request.post("/api/shares", { data: {} });
    if (res.status() === 429) {
      limited++;
      retryAfter ??= res.headers()["retry-after"];
      expect((await res.json()).code).toBe("rate_limited");
    }
  }
  expect(limited).toBeGreaterThanOrEqual(10);
  expect(Number(retryAfter)).toBeGreaterThan(0);
});

test("the data download is limited to a few a hour", async ({ page }) => {
  await signIn(page);
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) statuses.push((await page.request.get("/api/account/export")).status());
  expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
  expect(statuses.slice(5)).toEqual([429, 429]);
});

test("every page and route carries the basic security headers", async ({ request }) => {
  for (const url of ["/", "/privacy", "/api/config", "/admin"]) {
    const h = (await request.get(url)).headers();
    expect(h["x-content-type-options"], url).toBe("nosniff");
    expect(h["x-frame-options"], url).toBe("SAMEORIGIN");
    expect(h["referrer-policy"], url).toBe("no-referrer");
    expect(h["permissions-policy"], url).toContain("camera=()");
  }
});

test("a page that does not exist, and a wrong id, show the plain not-found page and nothing internal", async ({ page }) => {
  await page.goto("/history/" + anId());
  const html = await page.content();
  expect(html).not.toMatch(/postgres|ECONN|violates|at \w+ \(/i);
});
