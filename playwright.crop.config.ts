import { defineConfig } from "@playwright/test";

// Used only by scripts/crop/make-home-crop.spec.ts (see that file). Same mock-mode dev server as the
// e2e suite, on its own port, so no model is ever called.
const PORT = 3102;

export default defineConfig({
  testDir: "./scripts/crop",
  timeout: 120_000,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VERBATIM_MOCK: "1", ANTHROPIC_API_KEY: "", VERBATIM_DEMO: "0" },
  },
});
