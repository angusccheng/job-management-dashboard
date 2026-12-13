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
  // Headroom for a slow machine. The longest wait by design is about 1.2 s (a search error:
  // the pause in typing, a request, one retry after 500 ms, another request).
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
