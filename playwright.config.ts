import { defineConfig } from "@playwright/test";
import { ledgerPath } from "./e2e/test-user";

// Smoke tests run against a dev server in mock mode. ANTHROPIC_API_KEY is set
// to empty on purpose: Next.js never overrides a variable that is already set,
// so even if .env.local has a real key, these tests cannot reach Claude.
// The server is started and stopped by Playwright (one server at a time).
const PORT = 3101;
// Set E2E_BASE_URL to run against a mock-mode server that is already running
// (Next.js allows one dev server per project folder). Nothing is started then.
const EXTERNAL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  workers: 1,
  retries: 0,
  reporter: "list",
  // Before the first test and after the last one (even if tests failed), remove the throwaway
  // accounts the tests make (e2e-...@example.test) with their PDFs and rows. See e2e/cleanup.ts.
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL: EXTERNAL ?? `http://localhost:${PORT}`, viewport: { width: 1440, height: 900 } },
  webServer: EXTERNAL
    ? undefined
    : {
        command: `npx next dev -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: { VERBATIM_MOCK: "1", ANTHROPIC_API_KEY: "", VERBATIM_MOCK_DELAY_MS: "1500", VERBATIM_DEMO: "0", VERBATIM_E2E_AUTH: "1", VERBATIM_UPLOAD_PER_IP: "100000", E2E_USERS_LEDGER: ledgerPath(), CRON_SECRET: "e2e-cron-secret-0123456789" },
      },
});
