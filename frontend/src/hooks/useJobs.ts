import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchJobsPage, jobsListUrl } from "../api/jobs.ts";
import type { Job, JobListParams } from "../types/job.ts";
import { type JobsData, jobsKeys } from "./jobsCache.ts";

/**
 * How long a list counts as fresh, so that coming back from a job's page doesn't reload every page
 * of it. The user's own changes don't wait for this: they edit or invalidate the lists directly.
 */
const LIST_STALE_MS = 30_000;

function flattenPages(data: JobsData): Job[] {
  return data.pages.flatMap((page) => page.results);
}

/** The job list, loaded page by page. `data` is the flat list of every job loaded so far. */
export function useJobs(params: JobListParams) {
  return useInfiniteQuery({
    queryKey: jobsKeys.list(params),
    queryFn: ({ pageParam, signal }) => fetchJobsPage(pageParam, signal),
    initialPageParam: jobsListUrl(params),
    // `next` is a relative URL with the cursor in it; it is fetched exactly as given.
    getNextPageParam: (lastPage) => lastPage.next,
    select: flattenPages,
    staleTime: LIST_STALE_MS,
  });
}
