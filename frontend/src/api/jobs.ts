import type {
  Job,
  JobListParams,
  JobsPage,
  JobStatusEntry,
  StatusType,
} from "../types/job.ts";
import { listSearch } from "../utils/listParams.ts";
import { request } from "./client.ts";

const JOBS_URL = "/api/jobs/";

/** URL of a list's first page. Later pages come from `next`, never from here. */
export function jobsListUrl(params: JobListParams): string {
  return JOBS_URL + listSearch(params);
}

export function fetchJobsPage(url: string, signal: AbortSignal): Promise<JobsPage> {
  return request<JobsPage>(url, { signal });
}

/** The newest jobs whose name contains the term, at most `limit` of them. */
export function searchJobs(term: string, limit: number, signal: AbortSignal): Promise<JobsPage> {
  const query = new URLSearchParams({ search: term, page_size: String(limit) });
  return request<JobsPage>(`${JOBS_URL}?${query}`, { signal });
}

export function fetchJob(id: number, signal: AbortSignal): Promise<Job> {
  return request<Job>(`${JOBS_URL}${id}/`, { signal });
}

/** The job's status history, newest first. */
export function fetchJobStatuses(id: number, signal: AbortSignal): Promise<JobStatusEntry[]> {
  return request<JobStatusEntry[]>(`${JOBS_URL}${id}/statuses/`, { signal });
}

export function createJob(name: string): Promise<Job> {
  return request<Job>(JOBS_URL, { method: "POST", body: { name } });
}

export function updateJobStatus(id: number, status: StatusType): Promise<Job> {
  return request<Job>(`${JOBS_URL}${id}/`, { method: "PATCH", body: { status_type: status } });
}

export function deleteJob(id: number): Promise<void> {
  return request<void>(`${JOBS_URL}${id}/`, { method: "DELETE" });
}
