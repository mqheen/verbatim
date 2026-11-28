import { defineConfig } from "@playwright/test";

// Smoke tests run against a dev server in mock mode. ANTHROPIC_API_KEY is set
// to empty on purpose: Next.js never overrides a variable that is already set,
// so even if .env.local has a real key, these tests cannot reach Claude.
// The server is started and stopped by Playwright (one server at a time).
const PORT = 3101;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1440, height: 900 } },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VERBATIM_MOCK: "1", ANTHROPIC_API_KEY: "", VERBATIM_MOCK_DELAY_MS: "200", VERBATIM_DEMO: "0" },
  },
});
