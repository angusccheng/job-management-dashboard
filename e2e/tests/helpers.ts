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
export async function createJobViaApi(
  request: APIRequestContext,
  name = uniqueName(),
): Promise<CreatedJob> {
  const response = await request.post(JOBS_PATH, { data: { name } });
  expect(response.status(), "POST /api/jobs/ should return 201").toBe(201);
  return (await response.json()) as CreatedJob;
}

export async function createFailedJobViaApi(request: APIRequestContext): Promise<CreatedJob> {
  const job = await createJobViaApi(request);
  const response = await request.patch(`${JOBS_PATH}${job.id}/`, {
    data: { status_type: "FAILED" },
  });
  expect(response.status(), "PATCH /api/jobs/<id>/ should return 200").toBe(200);
  return job;
}

export function jobNameInput(page: Page): Locator {
  return page.getByRole("textbox", { name: "Job name", exact: true });
}

/** The toolbar's New job button. It opens the create row, or moves focus back into it. */
export function newJobButton(page: Page): Locator {
  return page.getByRole("button", { name: "New job", exact: true });
}

/** Opens the create row and waits for focus in its field. */
export async function openCreateForm(page: Page): Promise<void> {
  await newJobButton(page).click();
  await expect(jobNameInput(page)).toBeFocused();
}

export async function submitJobForm(page: Page, name: string): Promise<void> {
  await openCreateForm(page);
  await jobNameInput(page).fill(name);
  // exact: "Create your first job" would match too.
  await page.getByRole("button", { name: "Create", exact: true }).click();
}

/**
 * Waits for the first page of jobs (or the empty state). React runs the first render's effects
 * before it renders the data, so after this, global listeners such as the search shortcuts exist.
 */
export async function waitForJobList(page: Page): Promise<void> {
  const list = page.getByRole("list", { name: "Jobs", exact: true });
  const empty = page.getByText("No jobs yet", { exact: true });
  await expect(list.or(empty)).toBeVisible();
}

/** Scoped to the list, because toasts and the live region also contain names. */
export function jobRow(page: Page, name: string): Locator {
  return page
    .getByRole("list", { name: "Jobs", exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

/** A button in the job's row. */
export function rowButton(page: Page, jobName: string, buttonName: string): Locator {
  return jobRow(page, jobName).getByRole("button", { name: buttonName, exact: true });
}

/** The dialog that asks before deleting the job. */
export function deleteDialog(page: Page, jobName: string): Locator {
  return page.getByRole("alertdialog", { name: `Delete ${jobName}?`, exact: true });
}

/** Asks to delete the job with its trash button, in its row or on its page, and confirms. */
export async function deleteJob(page: Page, jobName: string): Promise<void> {
  await page.getByRole("button", { name: `Delete ${jobName}`, exact: true }).click();
  await deleteDialog(page, jobName).getByRole("button", { name: "Delete", exact: true }).click();
}

/** The job's status pill, in the list or on the job's own page. */
export function statusButton(page: Page, name: string): Locator {
  return page.getByRole("button", { name: `Status for ${name}`, exact: true });
}

/** A chip in the toolbar. The selected one has aria-current="true". */
export function filterChip(page: Page, label: string): Locator {
  return page
    .getByRole("navigation", { name: "Filter by status", exact: true })
    .getByRole("link", { name: label, exact: true });
}

export function toast(page: Page, message: string): Locator {
  return page.getByTestId("toast").getByText(message, { exact: true });
}

/**
 * How many live regions contain this text. Each would make screen readers read it out, so an
 * action's message should be in exactly one.
 */
export function liveRegionsWith(page: Page, text: string): Promise<number> {
  return page.evaluate((text) => {
    const selector =
      '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';
    const regions = [...document.querySelectorAll(selector)];
    // Nested regions would be counted twice, so count the outermost ones.
    return regions.filter(
      (region) => region.textContent?.includes(text) && !region.parentElement?.closest(selector),
    ).length;
  }, text);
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
