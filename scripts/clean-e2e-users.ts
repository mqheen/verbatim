// Lists, and with --delete removes, the throwaway test accounts (e2e-...@example.test) that test runs
// leave in the Supabase project if something went wrong, with their stored PDFs and usage rows.
//
//   npm run e2e:clean               list them, change nothing
//   npm run e2e:clean -- --delete   delete them
//   npm run e2e:clean -- --orphans  also list stored PDFs whose account no longer exists
//   npm run e2e:clean -- --delete --orphans   and delete those PDFs too
//
// Only addresses that match the test pattern are ever touched as accounts. Other accounts are counted,
// never named. A PDF counts as an orphan only if the first folder of its path is not an existing account.
import { createClient } from "@supabase/supabase-js";
import { deleteFiles, deleteTestUsers, findOrphanFiles, findTestUsers } from "../e2e/cleanup";

async function totalAccounts(): Promise<number> {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  let n = 0;
  for (let page = 1; ; page++) {
    const { data } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    n += data?.users.length ?? 0;
    if (!data || data.users.length < 1000) return n;
  }
}

async function main() {
  const doDelete = process.argv.includes("--delete");
  const orphans = process.argv.includes("--orphans");
  const users = await findTestUsers();
  const total = await totalAccounts();
  console.log(`${total} account${total === 1 ? "" : "s"} in the project: ${users.length} test account${users.length === 1 ? "" : "s"}, ${total - users.length} other.`);
  for (const u of users) console.log(`  ${u.email}  (created ${u.created_at})`);
  const files = orphans ? await findOrphanFiles() : [];
  if (orphans) console.log(`${files.length} stored PDF${files.length === 1 ? "" : "s"} with no account${files.length ? ":" : "."}`);
  for (const f of files) console.log(`  ${f}`);
  if (!doDelete) return console.log(users.length || files.length ? "Nothing was deleted. Run with --delete to remove what is listed above." : "Nothing to clean up.");
  if (files.length) {
    await deleteFiles(files);
    console.log(`Deleted ${files.length} orphaned PDF${files.length === 1 ? "" : "s"}.`);
  }
  if (users.length === 0) return console.log("No test accounts to delete.");
  const { deleted, failed } = await deleteTestUsers(users);
  console.log(`Deleted ${deleted} of ${users.length}.${failed.length ? ` Could not delete: ${failed.join("; ")}` : ""}`);
  const left = await totalAccounts();
  console.log(`${left} account${left === 1 ? "" : "s"} left in the project, ${(await findTestUsers()).length} of them test accounts.`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
