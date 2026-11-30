// Run after `npm run build`. Fails if anything that must stay on the server is in the files the
// browser downloads (.next/static): the value of any secret in the environment, a key-shaped
// string, or the name of a secret variable. Prints only what kind of thing was found and in which
// file, never the secret itself.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

try {
  process.loadEnvFile(".env.local");
} catch {
  // rely on the environment
}

const dir = ".next/static";
function walk(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(js|css|html|json|map|txt)$/.test(n) ? [p] : [];
  });
}

const secretValues = ["SUPABASE_SECRET_KEY", "ANTHROPIC_API_KEY", "CRON_SECRET", "SUPABASE_DB_URL"]
  .map((name) => ({ name, value: process.env[name] ?? "" }))
  .filter((s) => s.value.length >= 12);
const patterns: { what: string; re: RegExp }[] = [
  { what: "a Supabase secret key (sb_secret_...)", re: /sb_secret_[A-Za-z0-9_-]{10,}/ },
  { what: "an Anthropic key (sk-ant-...)", re: /sk-ant-[A-Za-z0-9_-]{10,}/ },
  { what: "the name SUPABASE_SECRET_KEY", re: /SUPABASE_SECRET_KEY/ },
  { what: "the name ANTHROPIC_API_KEY", re: /ANTHROPIC_API_KEY/ },
  { what: "the name CRON_SECRET", re: /CRON_SECRET/ },
  { what: "a database connection string with a password", re: /postgres(?:ql)?:\/\/[^:\s"']+:[^@\s"']+@/ },
];

let files: string[];
try {
  files = walk(dir);
} catch {
  console.error(`No ${dir}. Run "npm run build" first.`);
  process.exit(2);
}
const problems: string[] = [];
for (const f of files) {
  const t = readFileSync(f, "utf8");
  for (const s of secretValues) if (t.includes(s.value)) problems.push(`${f}: the value of ${s.name}`);
  for (const p of patterns) if (p.re.test(t)) problems.push(`${f}: ${p.what}`);
}
console.log(`Scanned ${files.length} files in ${dir} for ${secretValues.length} secret values and ${patterns.length} patterns.`);
if (problems.length) {
  console.error("FOUND in the browser bundle:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("The browser bundle holds no secrets.");
