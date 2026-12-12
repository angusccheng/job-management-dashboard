/**
 * Scrolls through thousands of jobs and reports what the browser went through. See README.md.
 * Not part of `make test`: it needs the jobdash-perf stack with at least a few thousand jobs.
 */
import { expect, type Page, test } from "@playwright/test";

const JOBS_TO_SCROLL = 5_000;
const STUCK_AFTER_MS = 15_000;

const SPEEDS = [
  { label: "brisk", pixelsPerFrame: 120 },
  { label: "very fast", pixelsPerFrame: 600 },
];

interface ScrollStats {
  /** Position in the list (1-based) to job id, for every row that was ever in the DOM. */
  seen: [number, number][];
  /** Positions that showed two different jobs. */
  conflicts: number;
  maxRows: number;
  longestFrameMs: number;
  framesOver50Ms: number;
  longestTaskMs: number;
  longTasks: number;
  loadingVisibleMs: number;
  longestLoadingMs: number;
}

declare global {
  interface Window {
    highestPosition: () => number;
    scrollStats: () => ScrollStats;
  }
}

/** Samples the page once per frame, from inside the page. */
function startRecording(): void {
  const seen = new Map<number, number>();
  const longTasks: number[] = [];
  let conflicts = 0;
  let maxRows = 0;
  let highest = 0;
  let longestFrameMs = 0;
  let framesOver50Ms = 0;
  let loadingVisibleMs = 0;
  let longestLoadingMs = 0;
  let currentLoadingMs = 0;
  let previous = performance.now();

  new PerformanceObserver((list) => {
    longTasks.push(...list.getEntries().map((entry) => entry.duration));
  }).observe({ type: "longtask" });

  function sample(now: number): void {
    const frameMs = now - previous;
    previous = now;
    longestFrameMs = Math.max(longestFrameMs, frameMs);
    if (frameMs > 50) framesOver50Ms += 1;

    const rows = document.querySelectorAll<HTMLElement>('[data-testid="job-row"]');
    maxRows = Math.max(maxRows, rows.length);
    for (const row of rows) {
      const position = Number(row.getAttribute("aria-posinset"));
      const id = Number(row.dataset["jobId"]);
      if (seen.has(position) && seen.get(position) !== id) conflicts += 1;
      seen.set(position, id);
      highest = Math.max(highest, position);
    }

    // The placeholder under the last loaded row: while it is on screen, the user is waiting.
    const placeholder = document.querySelector('[data-testid="job-list-skeleton"]');
    if (placeholder && placeholder.getBoundingClientRect().top < window.innerHeight) {
      loadingVisibleMs += frameMs;
      currentLoadingMs += frameMs;
      longestLoadingMs = Math.max(longestLoadingMs, currentLoadingMs);
    } else {
      currentLoadingMs = 0;
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);

  window.highestPosition = () => highest;
  window.scrollStats = () => ({
    seen: [...seen],
    conflicts,
    maxRows,
    longestFrameMs,
    framesOver50Ms,
    longestTaskMs: Math.max(0, ...longTasks),
    longTasks: longTasks.length,
    loadingVisibleMs,
    longestLoadingMs,
  });
}

function nextFrame(page: Page): Promise<void> {
  return page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
}

async function heapMegabytes(page: Page): Promise<number> {
  const client = await page.context().newCDPSession(page);
  await client.send("HeapProfiler.collectGarbage");
  const { usedSize } = await client.send("Runtime.getHeapUsage");
  await client.detach();
  return usedSize / 1024 / 1024;
}

for (const { label, pixelsPerFrame } of SPEEDS) {
  test(`scroll ${JOBS_TO_SCROLL} jobs, ${label}`, async ({ page }) => {
    test.setTimeout(10 * 60_000);

    const apiRequests: string[] = [];
    const loadedIds: number[] = [];
    let listRequestsInFlight = 0;
    const isList = (url: string) => new URL(url).pathname === "/api/jobs/";
    page.on("request", (request) => {
      if (!request.url().includes("/api/")) return;
      apiRequests.push(`${request.method()} ${new URL(request.url()).pathname}`);
      if (isList(request.url())) listRequestsInFlight += 1;
    });
    page.on("requestfailed", (request) => {
      if (isList(request.url())) listRequestsInFlight -= 1;
    });
    page.on("requestfinished", async (request) => {
      if (!isList(request.url())) return;
      const body = (await (await request.response())?.json()) as { results: { id: number }[] };
      loadedIds.push(...body.results.map((job) => job.id));
      listRequestsInFlight -= 1;
    });

    await page.goto("/");
    await expect(page.getByTestId("job-row").first()).toBeVisible();
    await page.evaluate(startRecording);
    const heapBefore = await heapMegabytes(page);

    // --- Scroll ---
    await page.mouse.move(640, 400);
    const start = Date.now();
    let position = 0;
    let lastProgress = start;
    while (position < JOBS_TO_SCROLL) {
      await page.mouse.wheel(0, pixelsPerFrame);
      await nextFrame(page);
      const reached = await page.evaluate(() => window.highestPosition());
      if (reached > position) {
        position = reached;
        lastProgress = Date.now();
      }
      expect(Date.now() - lastProgress, `stuck at job ${position}`).toBeLessThan(STUCK_AFTER_MS);
    }
    const seconds = (Date.now() - start) / 1000;
    const stats = await page.evaluate(() => window.scrollStats());
    const listRequests = apiRequests.length;

    // --- Change a status with all those jobs loaded ---
    // Move away from the end first, so that no next page is loading or about to.
    await page.mouse.wheel(0, -3_000);
    await nextFrame(page);
    await expect.poll(() => listRequestsInFlight).toBe(0);
    const heapAfter = await heapMegabytes(page);

    const jobId = await page.evaluate(() => {
      const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="job-row"]')];
      return rows.find((row) => row.getBoundingClientRect().top > 200)?.dataset["jobId"];
    });
    const status = page
      .locator(`[data-job-id="${jobId}"]`)
      .getByRole("button", { name: /^Status for / });
    const target = (await status.textContent()) === "Completed" ? "Failed" : "Completed";
    await status.click();
    const item = page.getByRole("menuitemradio", { name: target, exact: true });
    await expect(item).toBeVisible();

    const requestsBefore = apiRequests.length;
    const statusChange = status.evaluate(
      (button, expected) =>
        new Promise<{ shownMs: number; savedMs: number }>((resolve) => {
          let clicked = 0;
          let shownMs = 0;
          document.addEventListener("pointerdown", () => (clicked = performance.now()), {
            capture: true,
            once: true,
          });
          new MutationObserver((_records, observer) => {
            if (button.textContent !== expected) return;
            shownMs ||= performance.now() - clicked;
            if (button.getAttribute("aria-busy") === "true") return;
            observer.disconnect();
            resolve({ shownMs, savedMs: performance.now() - clicked });
          }).observe(button, {
            attributes: true,
            characterData: true,
            childList: true,
            subtree: true,
          });
        }),
      target,
    );
    await item.click();
    const { shownMs, savedMs } = await statusChange;
    await nextFrame(page);
    await nextFrame(page);
    const requestsForChange = apiRequests.slice(requestsBefore);

    const lines = {
      "jobs scrolled": `${position} in ${seconds.toFixed(1)} s`,
      "list requests": listRequests,
      "most rows in the DOM": stats.maxRows,
      "longest frame": `${stats.longestFrameMs.toFixed(0)} ms`,
      "frames over 50 ms": stats.framesOver50Ms,
      "long tasks (over 50 ms)": `${stats.longTasks}, longest ${stats.longestTaskMs.toFixed(0)} ms`,
      "placeholder on screen": `${stats.loadingVisibleMs.toFixed(0)} ms in all, longest ${stats.longestLoadingMs.toFixed(0)} ms`,
      "JS heap": `${heapBefore.toFixed(1)} MB -> ${heapAfter.toFixed(1)} MB`,
      "status change": `shown after ${shownMs.toFixed(0)} ms, saved after ${savedMs.toFixed(0)} ms`,
      "requests for that change": requestsForChange.join(", "),
    };
    console.log(
      Object.entries(lines)
        .map(([name, value]) => `    ${name.padEnd(26)}${value}`)
        .join("\n"),
    );

    // Every job was rendered, once, in the order the API returned it.
    const seen = new Map(stats.seen);
    const shownIds = Array.from({ length: JOBS_TO_SCROLL }, (_, index) => seen.get(index + 1));
    expect(shownIds).toEqual(loadedIds.slice(0, JOBS_TO_SCROLL));
    expect(new Set(shownIds).size).toBe(JOBS_TO_SCROLL);
    expect(stats.conflicts).toBe(0);
    expect(requestsForChange).toEqual([`PATCH /api/jobs/${jobId}/`]);
  });
}
