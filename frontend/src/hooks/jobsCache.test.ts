import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { Job, JobListParams } from "../types/job.ts";
import {
  editJob,
  editJobLists,
  type JobsData,
  jobsKeys,
  prependJob,
  refetchOtherLists,
  removeJob,
} from "./jobsCache.ts";

function job(id: number, changes: Partial<Job> = {}): Job {
  return {
    id,
    name: `Job ${id}`,
    current_status: "PENDING",
    created_at: "2026-12-13T12:00:00Z",
    updated_at: "2026-12-13T12:00:00Z",
    ...changes,
  };
}

/** A loaded list: one array of jobs per page. */
function list(...pages: Job[][]): JobsData {
  return {
    pages: pages.map((results, index) => ({
      results,
      next: index < pages.length - 1 ? `/api/jobs/?cursor=${index + 1}` : null,
      previous: index > 0 ? `/api/jobs/?cursor=${index - 1}` : null,
    })),
    pageParams: pages.map((_, index) => `/api/jobs/?cursor=${index}`),
  };
}

const ids = (data: JobsData | undefined) => data?.pages.map((page) => page.results.map((j) => j.id));

const DEFAULT_VIEW: JobListParams = {};
const FAILED_VIEW: JobListParams = { status: "FAILED" };

/** A client holding the default list and a filtered one, as after visiting both. */
function clientWithLists() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(jobsKeys.list(DEFAULT_VIEW), list([job(5), job(4)], [job(3)]));
  queryClient.setQueryData(
    jobsKeys.list(FAILED_VIEW),
    list([job(4, { current_status: "FAILED" })]),
  );
  return queryClient;
}

const listData = (queryClient: QueryClient, params: JobListParams) =>
  queryClient.getQueryData<JobsData>(jobsKeys.list(params));

describe("prependJob and removeJob", () => {
  it("puts a new job at the top of the first page only", () => {
    expect(ids(prependJob(list([job(2), job(1)], [job(0)]), job(9)))).toEqual([[9, 2, 1], [0]]);
  });

  it("doesn't list a job twice if it was already loaded", () => {
    expect(ids(prependJob(list([job(2)], [job(9)]), job(9)))).toEqual([[9, 2], []]);
  });

  it("removes a job from whichever page has it, and keeps the cursors", () => {
    const data = list([job(3), job(2)], [job(1)]);
    const removed = removeJob(data, 1);
    expect(ids(removed)).toEqual([[3, 2], []]);
    expect(removed.pages.map((page) => page.next)).toEqual(data.pages.map((page) => page.next));
    expect(removed.pageParams).toEqual(data.pageParams);
  });

  it("leaves the data it was given unchanged", () => {
    const data = list([job(2)]);
    prependJob(data, job(3));
    removeJob(data, 2);
    expect(ids(data)).toEqual([[2]]);
  });
});

describe("editJobLists", () => {
  it("with the default scope, edits every list", async () => {
    const queryClient = clientWithLists();
    await editJobLists(queryClient, (data) => removeJob(data, 4));
    expect(ids(listData(queryClient, DEFAULT_VIEW))).toEqual([[5], [3]]);
    expect(ids(listData(queryClient, FAILED_VIEW))).toEqual([[]]);
  });

  it("with the default-list scope, leaves filtered and sorted lists alone", async () => {
    const queryClient = clientWithLists();
    await editJobLists(queryClient, (data) => prependJob(data, job(6)), "default");
    expect(ids(listData(queryClient, DEFAULT_VIEW))).toEqual([[6, 5, 4], [3]]);
    expect(ids(listData(queryClient, FAILED_VIEW))).toEqual([[4]]);
  });

  it("loads a list that has nothing to edit yet, instead of inventing one", async () => {
    const queryClient = new QueryClient();
    // In the cache, but never loaded (or its first load failed).
    queryClient.getQueryCache().build(queryClient, { queryKey: jobsKeys.list(DEFAULT_VIEW) });
    await editJobLists(queryClient, (data) => prependJob(data, job(1)));
    const query = queryClient.getQueryCache().find({ queryKey: jobsKeys.list(DEFAULT_VIEW) });
    expect(query?.state.data).toBeUndefined();
    expect(query?.state.isInvalidated).toBe(true);
  });
});

describe("refetchOtherLists", () => {
  it("marks every list but the default one out of date", () => {
    const queryClient = clientWithLists();
    queryClient.setQueryData(jobsKeys.list({ ordering: "name" }), list([job(3)]));
    refetchOtherLists(queryClient);
    const isInvalidated = (params: JobListParams) =>
      queryClient.getQueryCache().find({ queryKey: jobsKeys.list(params), exact: true })?.state
        .isInvalidated;
    expect(isInvalidated(DEFAULT_VIEW)).toBe(false);
    expect(isInvalidated(FAILED_VIEW)).toBe(true);
    expect(isInvalidated({ ordering: "name" })).toBe(true);
  });
});

describe("editJob", () => {
  it("changes the job in every list and on its own page, and nothing else", async () => {
    const queryClient = clientWithLists();
    queryClient.setQueryData(jobsKeys.detail(4), job(4, { current_status: "FAILED" }));
    queryClient.setQueryData(jobsKeys.detail(5), job(5));

    await editJob(queryClient, 4, { current_status: "RUNNING" });

    const statuses = (data: JobsData | undefined) =>
      data?.pages.flatMap((page) => page.results.map((j) => `${j.id} ${j.current_status}`));
    expect(statuses(listData(queryClient, DEFAULT_VIEW))).toEqual([
      "5 PENDING",
      "4 RUNNING",
      "3 PENDING",
    ]);
    // Still listed under Failed: only the server can say it no longer belongs there.
    expect(statuses(listData(queryClient, FAILED_VIEW))).toEqual(["4 RUNNING"]);
    expect(queryClient.getQueryData<Job>(jobsKeys.detail(4))?.current_status).toBe("RUNNING");
    expect(queryClient.getQueryData<Job>(jobsKeys.detail(5))?.current_status).toBe("PENDING");
  });

  it("doesn't create a page for a job that was never loaded", async () => {
    const queryClient = clientWithLists();
    await editJob(queryClient, 99, { current_status: "RUNNING" });
    expect(queryClient.getQueryData(jobsKeys.detail(99))).toBeUndefined();
    expect(ids(listData(queryClient, DEFAULT_VIEW))).toEqual([[5, 4], [3]]);
  });
});
