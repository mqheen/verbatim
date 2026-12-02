import { cleanFromLedger, deleteTestUsers, findTestUsers } from "./cleanup";

// After the last test, always, even if tests failed: remove every test account this run created, with
// their files and rows. Two layers. The ledger lists the accounts the test server made. As a second
// check, any test account created since the run started is removed too (this also covers a server the
// run did not start, which has no ledger).
export default async function globalTeardown() {
  try {
    const fromLedger = await cleanFromLedger();
    const since = process.env.E2E_RUN_STARTED ? new Date(process.env.E2E_RUN_STARTED) : undefined;
    const rest = since ? await deleteTestUsers(await findTestUsers({ since })) : { deleted: 0, failed: [] as string[] };
    const failed = [...fromLedger.failed, ...rest.failed];
    console.log(`e2e cleanup: removed ${fromLedger.deleted + rest.deleted} test account${fromLedger.deleted + rest.deleted === 1 ? "" : "s"}${failed.length ? `, ${failed.length} could not be removed: ${failed.join("; ")}` : ""}`);
  } catch (err) {
    console.warn(`e2e cleanup skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}
