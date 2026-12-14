import { expect, type Page, test } from "@playwright/test";
import {
  createFailedJobViaApi,
  createJobViaApi,
  filterChip,
  JOBS_PATH,
  jobNameInput,
  openCreateForm,
  waitForJobList,
} from "./helpers";

/** What Django sends for an unhandled exception with DEBUG off. */
const SERVER_ERROR = {
  status: 500,
  contentType: "text/html",
  body: "<h1>Server Error (500)</h1>",
};

/** A word that only this test's jobs have, so a search finds them and nothing else. */
function uniqueWord(): string {
  return `w${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
}

function searchField(page: Page) {
  return page.getByRole("combobox", { name: "Search jobs", exact: true });
}

function resultList(page: Page) {
  return page.getByRole("listbox", { name: "Search results" });
}

function result(page: Page, name: string) {
  return resultList(page).getByRole("option", { name });
}

function isSearchRequest(url: URL): boolean {
  return url.pathname === JOBS_PATH && url.searchParams.has("search");
}

test("finds jobs by name, and the keyboard opens the one chosen", async ({ page, request }) => {
  // Two jobs with the same name: results are told apart by id, newest first.
  const name = `Search ${uniqueWord()}`;
  const older = await createJobViaApi(request, name);
  const newer = await createJobViaApi(request, name);
  await page.goto("/?status=PENDING");

  await searchField(page).click();
  await expect(searchField(page)).toBeFocused();
  const searchRequest = page.waitForRequest((r) => isSearchRequest(new URL(r.url())));
  await searchField(page).fill(name);

  const url = new URL((await searchRequest).url());
  expect(url.searchParams.get("search")).toBe(name);
  expect(url.searchParams.get("page_size")).toBe("10");
  const options = resultList(page).getByRole("option");
  await expect(options).toHaveCount(2);
  await expect(options.first()).toHaveAttribute("aria-selected", "true");

  // Down to the older one, and open it.
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/jobs/${older.id}`);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(resultList(page)).toHaveCount(0);
  await expect(searchField(page)).toHaveValue("");

  // Search from a job's page keeps that page's way back, to the Pending list.
  await page.keyboard.press("ControlOrMeta+K");
  await searchField(page).fill(name);
  await result(page, name).first().click();
  await expect(page).toHaveURL(`/jobs/${newer.id}`);
  await page.getByRole("link", { name: "Back to jobs", exact: true }).click();
  await expect(filterChip(page, "Pending")).toHaveAttribute("aria-current", "true");
});

test('"ID <id>" finds the job with that ID, and Enter opens it', async ({ page, request }) => {
  const job = await createJobViaApi(request, `By id ${uniqueWord()}`);
  await page.goto("/");
  await waitForJobList(page);

  await searchField(page).click();
  await searchField(page).fill(`ID ${job.id}`);

  const first = resultList(page).getByRole("option").first();
  await expect(first).toContainText(`ID ${job.id}`);
  await expect(first).toContainText(job.name);
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(resultList(page)).not.toHaveAttribute("data-stale");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/jobs/${job.id}`);
  await expect(page.getByRole("heading", { level: 1, name: job.name })).toBeVisible();
});

test("a number lists the job with that ID first, then the names containing it", async ({
  page,
  request,
}) => {
  const target = await createJobViaApi(request, `Target ${uniqueWord()}`);
  const run = await createJobViaApi(request, `Run #${target.id} ${uniqueWord()}`);
  await page.goto("/");
  await waitForJobList(page);
  await searchField(page).click();

  // From the first digit: an ID needs no 3 characters.
  await searchField(page).fill(String(target.id));
  const options = resultList(page).getByRole("option");
  await expect(options.first()).toContainText(`ID ${target.id}`);
  await expect(options.first()).toContainText(target.name);
  await expect(result(page, run.name)).toBeVisible();
  // Its own name may contain the number too, but it is listed once, as the ID match.
  await expect(result(page, target.name)).toHaveCount(1);

  // "#<id>" finds the same job by ID, and the job named "Run #<id>" by name.
  const answered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return isSearchRequest(url) && url.searchParams.get("search") === `#${target.id}`;
  });
  await searchField(page).fill(`#${target.id}`);
  await answered;
  await expect(resultList(page)).not.toHaveAttribute("data-stale");
  await expect(options.first()).toContainText(`ID ${target.id}`);
  await expect(result(page, run.name)).toBeVisible();
});

test("opens with its shortcuts, and Escape clears, then closes", async ({ page }) => {
  await page.goto("/");
  // A key sent before the shortcut listener exists would be lost.
  await waitForJobList(page);

  await page.keyboard.press("ControlOrMeta+K");
  await expect(searchField(page)).toBeFocused();
  await searchField(page).fill("ab");
  const hint = page.getByText("Type at least 3 characters, or a job's ID.");
  await expect(hint).toBeVisible();
  // Home and End move the cursor, as in any field.
  await page.keyboard.press("Home");
  await page.keyboard.type("x");
  await expect(searchField(page)).toHaveValue("xab");

  await page.keyboard.press("Escape");
  await expect(searchField(page)).toHaveValue("");
  await expect(hint).toBeVisible();
  // The second Escape closes the results. Focus stays in the bar, and typing reopens them.
  await page.keyboard.press("Escape");
  await expect(resultList(page)).toHaveCount(0);
  await expect(searchField(page)).toHaveAttribute("aria-expanded", "false");
  await expect(searchField(page)).toBeFocused();
  await page.keyboard.type("x");
  await expect(hint).toBeVisible();
  await expect(searchField(page)).toHaveAttribute("aria-expanded", "true");

  // "/" opens it from elsewhere, except while typing: in the job name field, it is a slash.
  await page.keyboard.press("Tab");
  await expect(resultList(page)).toHaveCount(0);
  await expect(searchField(page)).toHaveValue("");
  await page.keyboard.press("/");
  await expect(searchField(page)).toBeFocused();
  await expect(hint).toBeVisible();
  await openCreateForm(page);
  await expect(resultList(page)).toHaveCount(0);
  await page.keyboard.press("/");
  await expect(jobNameInput(page)).toHaveValue("/");
  await expect(resultList(page)).toHaveCount(0);
});

test("says when nothing matches", async ({ page }) => {
  await page.goto("/");
  await searchField(page).click();
  const word = uniqueWord();
  await searchField(page).fill(word);
  await expect(page.getByText(`No jobs match “${word}”.`)).toBeVisible();
});

test("a failed search shows an error, and Retry recovers by click or keyboard", async ({
  page,
  request,
}) => {
  const job = await createFailedJobViaApi(request);
  const error = page.getByText("Couldn't search.", { exact: false });
  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await page.route(isSearchRequest, (route) => route.fulfill(SERVER_ERROR));
  await page.goto("/");

  await searchField(page).click();
  await searchField(page).fill(job.name);
  // The app retries a failed read once by itself before showing the error.
  await expect(error).toBeVisible();

  await page.unroute(isSearchRequest);
  await retry.click();
  await expect(result(page, job.name)).toContainText("Failed");
  // The click on Retry left focus in the field.
  await expect(searchField(page)).toBeFocused();

  // Another term fails. Tab reaches Retry, and Enter presses it.
  await page.route(isSearchRequest, (route) => route.fulfill(SERVER_ERROR));
  await searchField(page).fill(job.name.slice(0, -1));
  await expect(error).toBeVisible();
  await page.unroute(isSearchRequest);
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(result(page, job.name)).toContainText("Failed");
});

test("Enter waits for the results of what was typed", async ({ page, request }) => {
  const word = uniqueWord();
  const first = await createJobViaApi(request, `${word} alpha`);
  const second = await createJobViaApi(request, `${word} beta`);

  // Hold the answer for the longer term, so the results on screen are still for the shorter one.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => isSearchRequest(url) && url.searchParams.get("search") === `${word} alpha`,
    async (route) => {
      await held;
      await route.continue();
    },
  );
  await page.goto("/");
  await searchField(page).click();
  await searchField(page).fill(word);
  await expect(result(page, second.name)).toHaveAttribute("aria-selected", "true");

  await searchField(page).fill(`${word} alpha`);
  await expect(resultList(page)).toHaveAttribute(
    "data-stale",
    "true",
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");

  release();
  await expect(result(page, second.name)).toHaveCount(0);
  await expect(result(page, first.name)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/jobs/${first.id}`);
});
