import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";

// Source-level security checks that run with the unit tests. The bundle itself is scanned after
// a build by scripts/check-bundle.ts.

const SRC = resolve("src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const files = walk(SRC);
// Comments are dropped: a comment that names a variable reads nothing.
const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const text = new Map(files.map((f) => [f, stripComments(readFileSync(f, "utf8"))]));
const rel = (f: string) => relative(process.cwd(), f);

const SECRET_NAMES = /SUPABASE_SECRET_KEY|ANTHROPIC_API_KEY|CRON_SECRET|SUPABASE_DB_URL/;

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base + ".ts", base + ".tsx", join(base, "index.ts"), join(base, "index.tsx"), base]) if (text.has(c)) return c;
  return null;
}
function importsOf(f: string): string[] {
  const out: string[] = [];
  // `import type` is erased at build time, so it brings no code into the browser.
  for (const m of (text.get(f) ?? "").matchAll(/(?:import|export)\s(?!type\s)[^"']*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']/g)) {
    const r = resolveImport(f, m[1] ?? m[2]);
    if (r) out.push(r);
  }
  return out;
}

// A module that must never reach the browser: marked server-only, reading a secret, or the model client.
const sensitive = (f: string) => /import\s+["']server-only["']/.test(text.get(f)!) || SECRET_NAMES.test(text.get(f)!) || f === join(SRC, "lib", "model.ts");

test("no browser code can reach a server-only module or a secret", () => {
  const clientFiles = files.filter((f) => /^\s*["']use client["']/.test(text.get(f)!));
  assert.ok(clientFiles.length > 10, "found the client components");
  const problems: string[] = [];
  for (const entry of clientFiles) {
    const seen = new Set<string>();
    const stack = [{ f: entry, via: [rel(entry)] }];
    while (stack.length) {
      const { f, via } = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      if (sensitive(f)) problems.push(via.join(" -> "));
      for (const next of importsOf(f)) stack.push({ f: next, via: [...via, rel(next)] });
    }
  }
  assert.deepEqual(problems, []);
});

test("secret names appear only in the few server files that need them", () => {
  const allowed = ["src/lib/supabase/admin.ts", "src/app/api/cron/retention/route.ts", "src/app/api/review/route.ts", "src/lib/public-error.ts", "src/lib/model.ts", "src/lib/mock.ts"];
  const found = files.filter((f) => SECRET_NAMES.test(text.get(f)!)).map(rel);
  for (const f of found) assert.ok(allowed.includes(f), `${f} mentions a secret name; if it is server-only, add it to this list on purpose`);
});

test("no variable that reaches the browser is named like a secret", () => {
  for (const f of files) {
    for (const m of text.get(f)!.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) assert.doesNotMatch(m[0], /SECRET|SERVICE|ANTHROPIC|CRON|DB_URL/, `${rel(f)} uses ${m[0]}`);
  }
  const example = readFileSync(".env.example", "utf8");
  for (const m of example.matchAll(/^(NEXT_PUBLIC_[A-Z0-9_]+)=/gm)) assert.doesNotMatch(m[1], /SECRET|SERVICE|ANTHROPIC|CRON|DB_URL/);
});

test("the secret-key client and the session helpers are marked server-only", () => {
  for (const f of ["src/lib/supabase/admin.ts", "src/lib/supabase/server.ts", "src/lib/api-auth.ts", "src/lib/quota.ts", "src/lib/review-store.ts"]) {
    assert.match(readFileSync(f, "utf8"), /import\s+["']server-only["']/, f);
  }
});

test("nothing in the app logs, so logs cannot hold document content", () => {
  const logging = files.filter((f) => /\bconsole\.(log|info|debug|warn|error|trace)\b/.test(text.get(f)!)).map(rel);
  assert.deepEqual(logging, []);
});

test("every route either checks who is asking or is on the public list, with a reason", () => {
  const routes = files.filter((f) => /[\\/]route\.ts$/.test(f));
  assert.ok(routes.length >= 15);
  const PUBLIC: Record<string, string> = {
    "src/app/api/config/route.ts": "public settings, nothing private",
    "src/app/api/samples/[name]/route.ts": "the demo PDFs, matched against a fixed list",
    "src/app/auth/callback/route.ts": "the sign-in return; exchanges a one-time code",
    "src/app/auth/signout/route.ts": "ends the caller's own session",
    "src/app/auth/test-login/route.ts": "test only; 404 unless the e2e switch is on and not in production",
    "src/app/s/[token]/pdf/[docId]/route.ts": "the share token is the key, checked with the same function as the page",
    "src/app/api/review/route.ts": "samples need no sign-in; uploads and saved documents check the session inside",
  };
  const checks = /requireUser\(|currentUser\(|cronAuthorized\(/;
  for (const f of routes) {
    const r = rel(f).split("\\").join("/");
    if (r in PUBLIC) continue;
    assert.match(text.get(f)!, checks, `${r} does not check who is asking`);
  }
  // The public list must not rot: every entry must still be a route.
  for (const k of Object.keys(PUBLIC)) assert.ok(routes.map((f) => rel(f).split("\\").join("/")).includes(k), `${k} is no longer a route`);
});

test("the review route turns a signed-out visitor away before it claims a usage slot or calls the model", () => {
  const t = text.get(join(SRC, "app", "api", "review", "route.ts"))!;
  const refuse = t.indexOf("if (!demo) return json(");
  const claim = t.indexOf("claimSlot(");
  const model = t.indexOf("reviewDocument(");
  assert.ok(refuse > 0, "the signed-out refusal is there");
  assert.ok(refuse < claim && claim < model, "refuse, then claim a slot, then call the model, in that order");
  // a signed-in review is charged to that user's daily limit and to the global cap, in one claim
  assert.match(t, /claimSlot\(account\?\.userId \?\? null, client\.model, limits\)/);
});

test("routes that take a body or an id validate it with zod or a shape check", () => {
  for (const f of files.filter((x) => /[\\/]api[\\/].*route\.ts$/.test(x))) {
    const t = text.get(f)!;
    if (/request\.json\(|req\.json\(|formData\(/.test(t) || /params/.test(t)) {
      assert.match(t, /from "zod"|parseChecklist|isValidTokenShape|findSample|cleanTitle|instanceof File/, `${rel(f)} reads input without a validation helper`);
    }
  }
});
