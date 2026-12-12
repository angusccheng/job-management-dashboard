import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { Job, JobListParams, JobsPage } from "../types/job.ts";

export const jobsKeys = {
  /** Prefix shared by every job list, whatever its filter or ordering. */
  lists: () => ["jobs", "list"] as const,
  list: (params: JobListParams) => [...jobsKeys.lists(), params] as const,
  /** Prefix shared by every mutation of one row. */
  row: (jobId: number) => ["jobs", "row", jobId] as const,
};

export type JobsData = InfiniteData<JobsPage, string>;

/**
 * The only way mutations change cached job lists.
 *
 * Edits the cache in place rather than invalidating, because refetching an infinite query
 * reloads every loaded page. That is safe here: the API's cursor is a keyset, so adding or
 * removing rows does not shift later pages.
 *
 * Fetches are cancelled first. A next-page fetch writes back the pages it started with, which
 * would silently undo an edit made in the meantime. JobList restarts it if it is still needed.
 *
 * The edits below assume the default list: no filter, newest first. Once filtering and sorting
 * exist (Phase 5), a list whose key has a status or a non-default ordering must be invalidated
 * here instead, or a job would stay in a list it no longer matches or appear in the wrong place.
 */
export async function updateJobLists(
  queryClient: QueryClient,
  edit: (data: JobsData) => JobsData,
): Promise<void> {
  const filter = { queryKey: jobsKeys.lists() };
  await queryClient.cancelQueries(filter);
  for (const [queryKey, data] of queryClient.getQueriesData<JobsData>(filter)) {
    if (data) {
      queryClient.setQueryData<JobsData>(queryKey, edit(data));
    } else {
      // Nothing loaded yet (or the first load failed), so there is nothing to edit: load it.
      void queryClient.invalidateQueries({ queryKey, exact: true });
    }
  }
}

function mapPages(data: JobsData, edit: (jobs: Job[], pageIndex: number) => Job[]): JobsData {
  return {
    ...data,
    pages: data.pages.map((page, index) => ({ ...page, results: edit(page.results, index) })),
  };
}

export function patchJob(data: JobsData, id: number, changes: Partial<Job>): JobsData {
  return mapPages(data, (jobs) =>
    jobs.map((job) => (job.id === id ? { ...job, ...changes } : job)),
  );
}

export function removeJob(data: JobsData, id: number): JobsData {
  return mapPages(data, (jobs) => jobs.filter((job) => job.id !== id));
}

/** Newest first, so a new job goes at the top of the first page. */
export function prependJob(data: JobsData, newJob: Job): JobsData {
  return mapPages(removeJob(data, newJob.id), (jobs, pageIndex) =>
    pageIndex === 0 ? [newJob, ...jobs] : jobs,
  );
}
