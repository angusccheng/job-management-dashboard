/** Single source of truth for status values. Mirrors StatusType in backend/jobs/models.py. */
export const JOB_STATUSES = ["PENDING", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"] as const;

export type StatusType = (typeof JOB_STATUSES)[number];

export const STATUS_LABELS: Record<StatusType, string> = {
  PENDING: "Pending",
  RUNNING: "Running",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

export const JOB_NAME_MAX_LENGTH = 255;

/** Orderings the list endpoint accepts (CLAUDE.md §7). The API default is "-created_at". */
export type JobOrdering = "-created_at" | "created_at" | "name" | "-name";

/** API representation of a job. Field names match the JSON. */
export interface Job {
  id: number;
  name: string;
  current_status: StatusType;
  /** ISO-8601, UTC */
  created_at: string;
  /** ISO-8601, UTC */
  updated_at: string;
}

/** One page of the list. `next` and `previous` are relative URLs, to be fetched as they are. */
export interface JobsPage {
  next: string | null;
  previous: string | null;
  results: Job[];
}

/** What identifies a job list. An absent field means the API default. */
export interface JobListParams {
  status?: StatusType;
  ordering?: JobOrdering;
}
