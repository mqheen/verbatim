import { cleanFromLedger } from "./cleanup";

// Before the first test: remove any test accounts a run that crashed left behind (they are in the
// ledger), and note when this run started.
export default async function globalSetup() {
  process.env.E2E_RUN_STARTED = new Date().toISOString();
  try {
    const { deleted, failed } = await cleanFromLedger();
    if (deleted || failed.length) console.log(`e2e cleanup (before the run): removed ${deleted} leftover test account${deleted === 1 ? "" : "s"}${failed.length ? `, ${failed.length} failed: ${failed.join("; ")}` : ""}`);
  } catch (err) {
    console.warn(`e2e cleanup (before the run) skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}
