import { type FocusEvent, useEffect, useRef } from "react";
import type { Job } from "../types/job.ts";

/**
 * When the focused row leaves the list, because the job was deleted or no longer matches the
 * filter, this moves focus to the list's heading. Otherwise the keyboard would start over at the
 * top of the page.
 */
export function useListFocus(jobs: Job[] | undefined) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusedJobId = useRef<number | null>(null);

  useEffect(() => {
    const id = focusedJobId.current;
    if (!jobs || id === null || jobs.some((job) => job.id === id)) return;
    focusedJobId.current = null;
    // Leave focus alone if the user has moved on.
    if (document.activeElement === document.body) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [jobs]);

  function handleFocus(event: FocusEvent<HTMLElement>) {
    // Not in a row: focus is in the row's menu, which is rendered at the end of the page.
    const row = event.target.closest<HTMLElement>("[data-job-id]");
    if (row) focusedJobId.current = Number(row.dataset["jobId"]);
  }

  return { headingRef, handleFocus };
}
