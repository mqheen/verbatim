// Applies the SQL files in supabase/migrations/ in order, once each. Reads the connection
// string from SUPABASE_DB_URL in .env.local. Each file runs in its own transaction, and the
// names of applied files are recorded in _verbatim.migrations (a schema the API does not expose).
//
//   npm run db:migrate
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

try {
  process.loadEnvFile(".env.local");
} catch {
  // rely on the shell environment
}

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL is not set. See docs/SETUP_SUPABASE.md.");
  const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    await client.query("create schema if not exists _verbatim");
    await client.query("create table if not exists _verbatim.migrations (name text primary key, applied_at timestamptz not null default now())");
    const done = new Set((await client.query("select name from _verbatim.migrations")).rows.map((r) => r.name as string));
    const dir = "supabase/migrations";
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    let applied = 0;
    for (const f of files) {
      if (done.has(f)) {
        console.log(`  already applied: ${f}`);
        continue;
      }
      process.stdout.write(`  applying ${f} ... `);
      try {
        await client.query("begin");
        await client.query(readFileSync(join(dir, f), "utf8"));
        await client.query("insert into _verbatim.migrations (name) values ($1)", [f]);
        await client.query("commit");
        console.log("done");
        applied++;
      } catch (err) {
        await client.query("rollback");
        console.log("FAILED");
        throw err;
      }
    }
    // Make sure the API roles pick up new tables and functions right away.
    await client.query("notify pgrst, 'reload schema'");
    console.log(applied === 0 ? "Nothing to apply." : `Applied ${applied} migration${applied === 1 ? "" : "s"}.`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
