import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://localhost:3186", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chromium" } }],
  webServer: {
    command: "node node_modules/next/dist/bin/next dev -p 3186",
    url: "http://localhost:3186/api/campus",
    env: {
      ADMIN_PASSWORD: "Playwright-local-admin-password-2027",
      ADMIN_SESSION_SECRET: "playwright-only-session-secret-change-per-test-process-12345",
    },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
