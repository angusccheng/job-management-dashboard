import { type APIRequestContext, expect, type Locator, type Page } from "@playwright/test";

export const JOBS_PATH = "/api/jobs/";

export interface CreatedJob {
  id: number;
  name: string;
}

export function uniqueName(): string {
  return `E2E ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Sets up a job without the UI, so that a broken form only fails the tests about the form. */
export async function createJobViaApi(request: APIRequestContext): Promise<CreatedJob> {
  const response = await request.post(JOBS_PATH, { data: { name: uniqueName() } });
  expect(response.status(), "POST /api/jobs/ should return 201").toBe(201);
  return (await response.json()) as CreatedJob;
}

export function jobNameInput(page: Page): Locator {
  return page.getByRole("textbox", { name: "Job name", exact: true });
}

export async function submitJobForm(page: Page, name: string): Promise<void> {
  await jobNameInput(page).fill(name);
  await page.getByRole("button", { name: "Create job", exact: true }).click();
}

/** Scoped to the list, because the page's live region also contains names ("Created X"). */
export function jobRow(page: Page, name: string): Locator {
  return page
    .getByRole("list", { name: "Jobs", exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

/** A button in the job's row. Exact, or "Delete X" would also match "Confirm delete X". */
export function rowButton(page: Page, jobName: string, buttonName: string): Locator {
  return jobRow(page, jobName).getByRole("button", { name: buttonName, exact: true });
}

export function statusButton(page: Page, name: string): Locator {
  return rowButton(page, name, `Status for ${name}`);
}

/** Picks a status from the job's menu. Does not wait for the save: see expectStatusSaved. */
export async function chooseStatus(page: Page, name: string, label: string): Promise<void> {
  await statusButton(page, name).click();
  // The menu is rendered at the end of the page, not inside the row.
  await page.getByRole("menuitemradio", { name: label, exact: true }).click();
}

/**
 * The pill shows a new status before the server has answered, and a failed save rolls it back.
 * So wait for the text, then for the save to finish, then check that the text is still there.
 */
export async function expectStatusSaved(page: Page, name: string, label: string): Promise<void> {
  const status = statusButton(page, name);
  await expect(status).toHaveText(label);
  await expect(status).toHaveAttribute("aria-busy", "false");
  await expect(status).toHaveText(label);
}
