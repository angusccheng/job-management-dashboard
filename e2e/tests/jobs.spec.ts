import { expect, type Page, type Route, test } from "@playwright/test";
import {
  chooseStatus,
  createJobViaApi,
  deleteDialog,
  deleteJob,
  expectStatusSaved,
  jobNameInput,
  jobRow,
  JOBS_PATH,
  newJobButton,
  openCreateForm,
  rowButton,
  statusButton,
  submitJobForm,
  uniqueName,
} from "./helpers";

/** What Django sends for an unhandled exception with DEBUG off. */
const SERVER_ERROR = {
  status: 500,
  contentType: "text/html",
  body: "<h1>Server Error (500)</h1>",
};

/** Requests to the job list and create endpoint, whatever their query string. */
function isJobsPath(url: URL): boolean {
  return url.pathname === JOBS_PATH;
}

/** The bodies of all requests the page sends with this method and path, from now on. */
function recordRequests(page: Page, method: string, path: string): unknown[] {
  const bodies: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() === method && new URL(request.url()).pathname === path) {
      bodies.push(request.postDataJSON());
    }
  });
  return bodies;
}

test.describe("creating a job", () => {
  test("adds it to the top of the list as Pending", async ({ page, request }) => {
    const olderJob = await createJobViaApi(request);
    const name = uniqueName();

    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Job Management Dashboard", exact: true }),
    ).toBeVisible();
    await expect(jobRow(page, olderJob.name)).toHaveAttribute("aria-posinset", "1");
    await expect(jobRow(page, olderJob.name)).toContainText(`ID ${olderJob.id} · created just now`);

    await submitJobForm(page, name);

    await expect(jobRow(page, name)).toHaveAttribute("aria-posinset", "1");
    await expect(jobRow(page, olderJob.name)).toHaveAttribute("aria-posinset", "2");
    await expect(statusButton(page, name)).toHaveText("Pending");
    await expect(jobNameInput(page)).toHaveValue("");

    await page.reload();

    await expect(jobRow(page, name)).toHaveAttribute("aria-posinset", "1");
    await expect(statusButton(page, name)).toHaveText("Pending");
  });

  test("New job opens an empty field without submitting it", async ({ page }) => {
    const createRequests = recordRequests(page, "POST", JOBS_PATH);
    await page.goto("/");
    await expect(jobNameInput(page)).toBeHidden();

    // A double-click, as on a desktop icon: the second click neither closes nor submits it.
    await newJobButton(page).dblclick();
    await expect(newJobButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect(jobNameInput(page)).toBeFocused();
    await expect(jobNameInput(page)).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveCount(0);

    // Enter creates too, and the field stays open for the next name.
    const name = uniqueName();
    await jobNameInput(page).fill(name);
    await jobNameInput(page).press("Enter");
    await expect(jobRow(page, name)).toBeVisible();
    await expect(jobNameInput(page)).toHaveValue("");
    await expect(jobNameInput(page)).toBeFocused();

    // Escape closes it once it is empty, and focus goes back to New job.
    await jobNameInput(page).press("Escape");
    await expect(jobNameInput(page)).toBeHidden();
    await expect(newJobButton(page)).toHaveAttribute("aria-expanded", "false");
    await expect(newJobButton(page)).toBeFocused();
    expect(createRequests).toEqual([{ name }]);
  });

  test("an empty list offers to create the first job", async ({ page }) => {
    // The shared database is never empty, so the first page is faked.
    const isJobList = (url: URL) => url.pathname === JOBS_PATH && !url.searchParams.has("search");
    await page.route(isJobList, (route) =>
      route.fulfill({ json: { next: null, previous: null, results: [] } }),
    );
    await page.goto("/");
    const createFirst = page.getByRole("button", { name: "Create your first job", exact: true });

    await createFirst.click();
    await expect(jobNameInput(page)).toBeFocused();

    // Create is open already: the button brings focus back to it.
    await jobNameInput(page).fill("Half typed");
    await createFirst.focus();
    await createFirst.click();
    await expect(jobNameInput(page)).toBeFocused();
    await expect(jobNameInput(page)).toHaveValue("Half typed");
  });

  test("a half-typed name stays, and an empty field closes on a click elsewhere", async ({
    page,
    request,
  }) => {
    const job = await createJobViaApi(request);
    await page.goto("/");
    const search = page.getByRole("combobox", { name: "Search jobs", exact: true });
    // The page's empty left margin, by window position: with few jobs the body is shorter than
    // 400px, and a click "on the body" there would land on <html> and never happen.
    const clickElsewhere = () => page.mouse.click(10, 400);

    // A draft survives Escape, a search and a click elsewhere.
    await openCreateForm(page);
    await jobNameInput(page).fill("Half typed");
    await jobNameInput(page).press("Escape");
    await expect(jobNameInput(page)).toBeFocused();
    await search.click();
    await search.fill(job.name);
    await expect(page.getByRole("option", { name: job.name })).toBeVisible();
    await clickElsewhere();
    await expect(page.getByRole("listbox", { name: "Search results" })).toHaveCount(0);
    await expect(jobNameInput(page)).toBeVisible();
    await expect(jobNameInput(page)).toHaveValue("Half typed");

    // Empty, it closes.
    await jobNameInput(page).fill("");
    await clickElsewhere();
    await expect(jobNameInput(page)).toBeHidden();

    // Without motion it closes at once, and everything below it moves up. A click on a job must
    // still open that job: the row may only close once the click has landed.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCreateForm(page);
    await jobRow(page, job.name).getByRole("link", { name: job.name, exact: true }).click();
    await expect(page).toHaveURL(`/jobs/${job.id}`);
  });

  const invalidNames = [
    { description: "an empty", value: "" },
    { description: "a whitespace-only", value: "   " },
  ];
  for (const { description, value } of invalidNames) {
    test(`rejects ${description} name without sending a request`, async ({ page }) => {
      const createRequests = recordRequests(page, "POST", JOBS_PATH);
      await page.goto("/");

      await submitJobForm(page, value);

      // The server words this error differently, so this text can only come from the form itself.
      await expect(page.getByRole("alert")).toHaveText("Enter a job name.");
      await expect(jobNameInput(page)).toHaveAttribute("aria-invalid", "true");

      // Then create a valid job. If its request is the only one recorded, the recorder works and
      // the invalid name was not sent late either.
      const validName = uniqueName();
      await submitJobForm(page, validName);
      await expect(jobRow(page, validName)).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
      expect(createRequests).toEqual([{ name: validName }]);
    });
  }

  test("shows the server's errors, and keeps the name to try again", async ({ page }) => {
    const name = uniqueName();
    const failCreate = async (response: Parameters<Route["fulfill"]>[0]) => {
      await page.unroute(isJobsPath);
      await page.route(isJobsPath, (route) =>
        route.request().method() === "POST" ? route.fulfill(response) : route.fallback(),
      );
    };
    const field = jobNameInput(page);
    const error = page.getByRole("alert");
    await page.goto("/");

    // An error about the name goes on the field.
    await failCreate({ status: 400, json: { name: ["The server refuses this name."] } });
    await submitJobForm(page, name);
    await expect(error).toHaveText("The server refuses this name.");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAttribute("aria-describedby", (await error.getAttribute("id")) ?? "");
    await expect(field).toHaveValue(name);

    // Any other failure is shown under the field, which is then not marked invalid.
    await failCreate(SERVER_ERROR);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(error).toHaveText(/^Couldn't create the job\. /);
    await expect(field).toHaveAttribute("aria-invalid", "false");
    await expect(field).toHaveValue(name);

    // Once the server accepts it, the job is created and the field is ready for the next one.
    await page.unroute(isJobsPath);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(jobRow(page, name)).toBeVisible();
    await expect(field).toHaveValue("");
    await expect(error).toHaveCount(0);
  });
});

test.describe("changing a job's status", () => {
  test("shows the new status and keeps it after a reload", async ({ page, request }) => {
    const { name } = await createJobViaApi(request);
    await page.goto("/");
    // Choosing the current status does nothing, so make sure this is a real change.
    await expect(statusButton(page, name)).toHaveText("Pending");

    await chooseStatus(page, name, "Running");
    await expectStatusSaved(page, name, "Running");

    await page.reload();
    await expect(statusButton(page, name)).toHaveText("Running");
  });

  test("focus returns to the pill after a keyboard choice", async ({ page, request }) => {
    const { name } = await createJobViaApi(request);
    await page.goto("/");

    await statusButton(page, name).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitemradio", { name: "Pending", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    // The menu moves focus in a timer, so a second key sent at once would still go to Pending.
    await expect(page.getByRole("menuitemradio", { name: "Running", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");

    await expectStatusSaved(page, name, "Running");
    await expect(statusButton(page, name)).toBeFocused();
  });

  test("focus moved elsewhere right after a choice stays there", async ({ page, request }) => {
    const { name } = await createJobViaApi(request);
    await page.goto("/");
    await statusButton(page, name).click();
    const item = page.getByRole("menuitemradio", { name: "Running", exact: true });
    await expect(item).toBeVisible();

    // The menu library focuses the pill in a timer after the menu closes. A person can't move
    // focus before that, but a script can, and it used to lose focus to the pill.
    const focusedElement = await item.evaluate(async (menuItem: HTMLElement) => {
      const field = document.body.appendChild(document.createElement("input"));
      field.setAttribute("aria-label", "Somewhere else");
      menuItem.click();
      await Promise.resolve();
      field.focus();
      await new Promise((resolve) => setTimeout(resolve, 100));
      return document.activeElement?.getAttribute("aria-label");
    });

    expect(focusedElement).toBe("Somewhere else");
  });

  test("rolls back and shows an error on the row when the server fails", async ({
    page,
    request,
  }) => {
    const { id, name } = await createJobViaApi(request);

    // Hold the response until the optimistic status has been seen, so there is nothing to race.
    let sendResponse: () => void = () => undefined;
    const responseHeld = new Promise<void>((resolve) => {
      sendResponse = resolve;
    });
    await page.route(`**${JOBS_PATH}${id}/`, async (route) => {
      await responseHeld;
      await route.fulfill(SERVER_ERROR);
    });

    await page.goto("/");
    const status = statusButton(page, name);
    await expect(status).toHaveText("Pending");

    await chooseStatus(page, name, "Running");
    await expect(status).toHaveText("Running");
    await expect(status).toHaveAttribute("aria-busy", "true");

    sendResponse();

    await expect(jobRow(page, name).getByRole("alert")).toContainText(
      "Couldn't change the status.",
    );
    await expect(status).toHaveText("Pending");
    await expect(status).toHaveAttribute("aria-busy", "false");
  });
});

test.describe("deleting a job", () => {
  test("removes it for good once confirmed", async ({ page, request }) => {
    const otherJob = await createJobViaApi(request);
    const { name } = await createJobViaApi(request);
    await page.goto("/");

    await deleteJob(page, name);

    // Not optimistic: the row only goes away once the server has answered. Focus was on its
    // trash button, so it moves to the list's heading instead of the top of the page.
    await expect(jobRow(page, name)).toHaveCount(0);
    await expect(jobRow(page, otherJob.name)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Jobs", exact: true })).toBeFocused();

    await page.reload();

    // Wait for the list first: no job is on the page while it is still loading.
    await expect(jobRow(page, otherJob.name)).toBeVisible();
    await expect(jobRow(page, name)).toHaveCount(0);
  });

  test("keeps it when cancelled", async ({ page, request }) => {
    const { id, name } = await createJobViaApi(request);
    const deleteRequests = recordRequests(page, "DELETE", `${JOBS_PATH}${id}/`);
    await page.goto("/");

    const trash = rowButton(page, name, `Delete ${name}`);
    const dialog = deleteDialog(page, name);
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });

    // Focus starts on Cancel, so Enter pressed twice doesn't delete. Both ways out of the dialog
    // return focus to the trash button and leave nothing behind that blocks the page.
    for (const close of ["click Cancel", "press Escape"]) {
      await trash.click();
      await expect(dialog).toContainText("This also deletes its status history.");
      await expect(cancel).toBeFocused();
      await (close === "click Cancel" ? cancel.click() : page.keyboard.press("Escape"));

      await expect(dialog).toHaveCount(0);
      await expect(trash).toBeFocused();
      await expect(page.locator("body")).not.toHaveAttribute("data-scroll-locked");
      await expect(page.locator("body")).not.toHaveCSS("pointer-events", "none");
    }

    await page.reload();
    await expect(jobRow(page, name)).toBeVisible();
    expect(deleteRequests).toEqual([]);
  });
});

test("a failed list load shows an error, and Retry recovers", async ({ page, request }) => {
  const { name } = await createJobViaApi(request);
  // Fails every attempt, because the app retries a failed load once by itself.
  await page.route(isJobsPath, (route) => route.fulfill(SERVER_ERROR));

  await page.goto("/");

  const errorBanner = page.getByRole("alert").filter({ hasText: "Couldn't load jobs" });
  await expect(errorBanner).toBeVisible();
  await expect(jobRow(page, name)).toHaveCount(0);

  await page.unroute(isJobsPath);
  await errorBanner.getByRole("button", { name: "Retry", exact: true }).click();

  await expect(jobRow(page, name)).toBeVisible();
  await expect(errorBanner).toHaveCount(0);
});
