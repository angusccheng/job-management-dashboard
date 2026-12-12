import { expect, test } from "@playwright/test";

test("dashboard loads and reaches the API", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Job Management Dashboard" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Job name" })).toBeVisible();
  // Either one proves the list request succeeded: a failure shows an error banner instead.
  await expect(page.getByRole("list", { name: "Jobs" }).or(page.getByText("No jobs yet"))).toBeVisible();
});
