import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchJobsPage, jobsListUrl } from "../api/jobs.ts";
import type { Job, JobListParams } from "../types/job.ts";
import { type JobsData, jobsKeys } from "./jobsCache.ts";

function flattenPages(data: JobsData): Job[] {
  return data.pages.flatMap((page) => page.results);
}

/** The job list, loaded page by page. `data` is the flat list of every job loaded so far. */
export function useJobs(params: JobListParams = {}) {
  return useInfiniteQuery({
    queryKey: jobsKeys.list(params),
    queryFn: ({ pageParam, signal }) => fetchJobsPage(pageParam, signal),
    initialPageParam: jobsListUrl(params),
    // `next` is a relative URL with the cursor in it; it is fetched exactly as given.
    getNextPageParam: (lastPage) => lastPage.next,
    select: flattenPages,
  });
}
