import { expect, type Page, test } from "@playwright/test";
import {
  chooseStatus,
  createFailedJobViaApi,
  createJobViaApi,
  filterChip,
  JOBS_PATH,
  jobRow,
  liveRegionsWith,
  statusButton,
  submitJobForm,
  toast,
} from "./helpers";

test("a job leaves the Failed view when its status changes", async ({ page, request }) => {
  const failedJob = await createFailedJobViaApi(request);
  const job = await createFailedJobViaApi(request);
  const pendingJob = await createJobViaApi(request);
  await page.goto("/");
  await expect(jobRow(page, pendingJob.name)).toBeVisible();

  await filterChip(page, "Failed").click();

  await expect(page).toHaveURL("/?status=FAILED");
  await expect(jobRow(page, job.name)).toBeVisible();
  await expect(jobRow(page, pendingJob.name)).toHaveCount(0);

  await chooseStatus(page, job.name, "Running");

  // The toast appears once the server has answered. It is in one live region, so screen readers
  // announce it once.
  const message = `Marked as Running · ${job.name}`;
  await expect(toast(page, message)).toBeVisible();
  expect(await liveRegionsWith(page, message)).toBe(1);
  await expect(jobRow(page, job.name)).toHaveCount(0);
  await expect(jobRow(page, failedJob.name)).toBeVisible();

  await page.reload();

  await expect(filterChip(page, "Failed")).toHaveAttribute("aria-current", "true");
  await expect(jobRow(page, failedJob.name)).toBeVisible();
  await expect(jobRow(page, job.name)).toHaveCount(0);

  await page.goBack();

  await expect(page).toHaveURL("/");
  await expect(filterChip(page, "All")).toHaveAttribute("aria-current", "true");
  await expect(statusButton(page, job.name)).toHaveText("Running");
});

test("sorting by name survives a reload, and a new job goes to its place", async ({
  page,
  request,
}) => {
  // Only the first rows of a list are in the DOM. Digits sort before letters, and this number
  // gets smaller over time, so these jobs come first however many jobs there are.
  const prefix = `${10 ** 14 - Date.now()} E2E`;
  const [a, b, c, d] = [`${prefix} a`, `${prefix} B`, `${prefix} c`, `${prefix} D`] as const;
  // In this order, so that neither newest nor oldest first happens to be alphabetical too.
  for (const name of [b, c, a]) {
    await createJobViaApi(request, name);
  }
  await page.goto("/");
  await expectOrder(page, prefix, [a, c, b]);

  await page.getByRole("button", { name: "Sort: Newest", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Name A–Z", exact: true }).click();

  await expect(page).toHaveURL("/?ordering=name");
  await expectOrder(page, prefix, [a, b, c]);

  await page.reload();

  await expect(page.getByRole("button", { name: "Sort: Name A–Z", exact: true })).toBeVisible();
  await expectOrder(page, prefix, [a, b, c]);

  await submitJobForm(page, d);

  await expect(toast(page, `Job created · ${d}`)).toBeVisible();
  await expectOrder(page, prefix, [a, b, c, d]);
});

test("the list loads the following pages from each page's next link", async ({
  page,
  request,
}) => {
  // Five jobs at the top of the list (newest first), and pages of two rows instead of 50, so
  // the last three can only arrive through the cursors in the API's next links.
  const prefix = `E2E pages ${Date.now()}`;
  const names = ["1", "2", "3", "4", "5"].map((n) => `${prefix} ${n}`);
  for (const name of names) {
    await createJobViaApi(request, name);
  }
  const cursorRequests: URL[] = [];
  await page.route(
    (url) => url.pathname === JOBS_PATH && !url.searchParams.has("search"),
    (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.has("cursor")) {
        cursorRequests.push(url);
        return route.fallback();
      }
      url.searchParams.set("page_size", "2");
      return route.fallback({ url: url.toString() });
    },
  );

  await page.goto("/");

  await expectOrder(page, prefix, names.toReversed());
  expect(cursorRequests.length).toBeGreaterThanOrEqual(2);
  // The links were used as given: the server kept the page size in them.
  expect(cursorRequests.every((url) => url.searchParams.get("page_size") === "2")).toBe(true);
});

/** The jobs whose name contains `text`, from top to bottom. */
async function expectOrder(page: Page, text: string, names: string[]): Promise<void> {
  const links = page.getByRole("list", { name: "Jobs", exact: true }).getByRole("link");
  await expect(links.filter({ hasText: text })).toHaveText(names);
}
