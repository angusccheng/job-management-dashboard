import { hashKey, type InfiniteData, type QueryClient, type QueryKey } from "@tanstack/react-query";
import type { Job, JobListParams, JobsPage } from "../types/job.ts";

export const jobsKeys = {
  /** Prefix shared by every job list, whatever its filter or ordering. */
  lists: () => ["jobs", "list"] as const,
  list: (params: JobListParams) => [...jobsKeys.lists(), params] as const,
  /** Prefix shared by everything loaded for one job's own page. */
  job: (jobId: number) => ["jobs", "job", jobId] as const,
  detail: (jobId: number) => [...jobsKeys.job(jobId), "detail"] as const,
  statuses: (jobId: number) => [...jobsKeys.job(jobId), "statuses"] as const,
  /** The header's search. Not a list: the cache rule doesn't touch it. */
  search: (term: string) => ["jobs", "search", term] as const,
  /** Prefix shared by every mutation of one job. */
  row: (jobId: number) => ["jobs", "row", jobId] as const,
};

export type JobsData = InfiniteData<JobsPage, string>;

/** No filter, newest first: the one list where we know where a new or changed job belongs. */
function isDefaultList(queryKey: QueryKey): boolean {
  return hashKey(queryKey) === hashKey(jobsKeys.list({}));
}

/**
 * Edits cached lists in place rather than refetching, because refetching an infinite query reloads
 * every loaded page. That is safe: the API's cursor is a keyset, so adding or removing rows does
 * not shift later pages.
 *
 * `scope` must be "default" for an edit that is only right in the default list, such as putting a
 * new job at the top. Follow those with `refetchOtherLists`.
 *
 * Fetches are cancelled first. A fetch writes back the pages it started with, which would silently
 * undo an edit made in the meantime. JobList starts a cancelled next-page fetch again if it is still
 * needed. A cancelled refetch is not started again: the list keeps its pages, with the edit.
 */
export async function editJobLists(
  queryClient: QueryClient,
  edit: (data: JobsData) => JobsData,
  scope: "all" | "default" = "all",
): Promise<void> {
  const filter = { queryKey: jobsKeys.lists() };
  await queryClient.cancelQueries(filter);
  for (const [queryKey, data] of queryClient.getQueriesData<JobsData>(filter)) {
    if (scope === "default" && !isDefaultList(queryKey)) {
      continue;
    }
    if (data) {
      queryClient.setQueryData<JobsData>(queryKey, edit(data));
    } else {
      // Nothing loaded yet (or the first load failed), so there is nothing to edit: load it.
      void queryClient.invalidateQueries({ queryKey, exact: true });
    }
  }
}

/**
 * Refetches the filtered and sorted lists, because only the server knows whether a new or changed
 * job belongs in them, and where. Lists that aren't on screen are refetched when they next are.
 *
 * Call it once the server has answered. Any earlier, and it would bring back the old data.
 */
export function refetchOtherLists(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({
    queryKey: jobsKeys.lists(),
    predicate: ({ queryKey }) => !isDefaultList(queryKey),
  });
}

/** Changes one job wherever it is cached: in every list, and for its own page. */
export async function editJob(
  queryClient: QueryClient,
  id: number,
  changes: Partial<Job>,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: jobsKeys.job(id) });
  queryClient.setQueryData<Job>(jobsKeys.detail(id), (job) => job && { ...job, ...changes });
  await editJobLists(queryClient, (data) => patchJob(data, id, changes));
}

/** The job as the lists know it, if any of them has loaded it. */
export function findLoadedJob(queryClient: QueryClient, id: number): Job | undefined {
  for (const [, data] of queryClient.getQueriesData<JobsData>({ queryKey: jobsKeys.lists() })) {
    const job = data?.pages.flatMap((page) => page.results).find((item) => item.id === id);
    if (job) return job;
  }
  return undefined;
}

function mapPages(data: JobsData, edit: (jobs: Job[], pageIndex: number) => Job[]): JobsData {
  return {
    ...data,
    pages: data.pages.map((page, index) => ({ ...page, results: edit(page.results, index) })),
  };
}

function patchJob(data: JobsData, id: number, changes: Partial<Job>): JobsData {
  return mapPages(data, (jobs) =>
    jobs.map((job) => (job.id === id ? { ...job, ...changes } : job)),
  );
}

export function removeJob(data: JobsData, id: number): JobsData {
  return mapPages(data, (jobs) => jobs.filter((job) => job.id !== id));
}

/** Newest first, so a new job goes at the top of the first page. Only right in the default list. */
export function prependJob(data: JobsData, newJob: Job): JobsData {
  return mapPages(removeJob(data, newJob.id), (jobs, pageIndex) =>
    pageIndex === 0 ? [newJob, ...jobs] : jobs,
  );
}
