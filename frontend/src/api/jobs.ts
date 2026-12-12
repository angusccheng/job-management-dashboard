import type { Job, JobListParams, JobsPage, StatusType } from "../types/job.ts";
import { request } from "./client.ts";

const JOBS_URL = "/api/jobs/";

/** URL of a list's first page. Later pages come from `next`, never from here. */
export function jobsListUrl({ status, ordering }: JobListParams): string {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (ordering) query.set("ordering", ordering);
  return query.size > 0 ? `${JOBS_URL}?${query.toString()}` : JOBS_URL;
}

export function fetchJobsPage(url: string, signal: AbortSignal): Promise<JobsPage> {
  return request<JobsPage>(url, { signal });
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
