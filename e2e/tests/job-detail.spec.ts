import { expect, type Page, test } from "@playwright/test";
import {
  chooseStatus,
  createJobViaApi,
  deleteJob,
  expectStatusSaved,
  filterChip,
  jobRow,
  JOBS_PATH,
  toast,
} from "./helpers";

test("shows a job's history, which grows with each status change", async ({ page, request }) => {
  const { id, name } = await createJobViaApi(request);
  const history = page.getByRole("list", { name: "Status history" }).getByRole("listitem");
  await page.goto("/?status=PENDING");

  await jobRow(page, name).getByRole("link", { name, exact: true }).click();

  await expect(page).toHaveURL(`/jobs/${id}`);
  await expect(page).toHaveTitle(`${name} · Job Management Dashboard`);
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  await expect(history).toHaveText([/^Pending · for under 1m so far/]);

  await chooseStatus(page, name, "Running");
  await expectStatusSaved(page, name, "Running");
  // A status that has ended shows how long it lasted: here, a few seconds.
  const lasted = /(under 1s|\d+s)/.source;
  await expect(history).toHaveText([
    /^Running · for under 1m so far/,
    new RegExp(`^Pending · ${lasted}`),
  ]);

  await chooseStatus(page, name, "Completed");
  await expectStatusSaved(page, name, "Completed");
  const fullHistory = [
    /^Completed · just now/,
    new RegExp(`^Running · ${lasted}`),
    new RegExp(`^Pending · ${lasted}`),
  ];
  await expect(history).toHaveText(fullHistory);

  await page.reload();
  await expect(history).toHaveText(fullHistory);

  await page.getByRole("link", { name: "Back to jobs", exact: true }).click();
  await expect(page).toHaveURL("/?status=PENDING");
  await expect(page).toHaveTitle("Jobs · Job Management Dashboard");
  await expect(filterChip(page, "Pending")).toHaveAttribute("aria-current", "true");
});

test("deleting a job from its own page returns to the list", async ({ page, request }) => {
  const otherJob = await createJobViaApi(request);
  const { id, name } = await createJobViaApi(request);
  await page.goto(`/jobs/${id}`);

  await deleteJob(page, name);

  await expect(page).toHaveURL("/");
  await expect(toast(page, `Job deleted · ${name}`)).toBeVisible();
  await expect(jobRow(page, otherJob.name)).toBeVisible();
  await expect(jobRow(page, name)).toHaveCount(0);

  await page.goto(`/jobs/${id}`);
  await expectMessagePage(page, "Job not found");
});

test("a missing job and an unknown URL show a 404 page with a way back", async ({
  page,
  request,
}) => {
  const { id } = await createJobViaApi(request);
  expect((await request.delete(`${JOBS_PATH}${id}/`)).status()).toBe(204);

  await page.goto(`/jobs/${id}`);
  await expectMessagePage(page, "Job not found");

  await page.goto("/no/such/page");
  await expectMessagePage(page, "Page not found");

  await page.getByRole("link", { name: "Go to jobs", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(filterChip(page, "All")).toBeVisible();
});

async function expectMessagePage(page: Page, title: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  await expect(page).toHaveTitle(`${title} · Job Management Dashboard`);
}
