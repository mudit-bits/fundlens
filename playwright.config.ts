import { defineConfig } from "@playwright/test";

// Runs against a production build on port 3123: `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3123",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
    {
      name: "mobile",
      use: { browserName: "chromium", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
    },
  ],
  webServer: {
    command: "npx next start -p 3123",
    url: "http://localhost:3123",
    reuseExistingServer: false,
    // Browser tests run many searches from one address; scripts/check-matches.mts checks the real limit.
    // No Claude in browser tests: results stay predictable and cost nothing. `npm run check:matches -- --expect ai` tests Claude.
    env: { MATCH_RATE_LIMIT: "1000", ANTHROPIC_API_KEY: "", REMOVAL_REQUEST_EMAIL: "removals@fundlens.test" },
    timeout: 60_000,
  },
});
