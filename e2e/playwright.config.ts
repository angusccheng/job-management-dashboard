import { defineConfig, devices } from "@playwright/test";

// Inside Docker (make test) BASE_URL is http://frontend; locally it targets `make up`.
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  // One shared database, so tests run one at a time.
  fullyParallel: false,
  workers: 1,
  // A flaky test is a bug to fix, not to hide.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
