import { expect, test } from "@playwright/test";

test("dashboard loads and reaches the API", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Job Management Dashboard" })).toBeVisible();
  // The page starts at "API: checking" and settles on ok/unavailable; the assertion waits for ok.
  await expect(page.getByRole("status")).toHaveText("API: ok");
});
