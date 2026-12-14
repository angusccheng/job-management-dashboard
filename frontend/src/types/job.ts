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

/** Statuses a job can wait or work in. The others mean it has ended. */
export const ACTIVE_STATUSES: readonly StatusType[] = ["PENDING", "RUNNING"];

export const JOB_NAME_MAX_LENGTH = 255;

/** Orderings the list endpoint accepts (CLAUDE.md §7). */
export const JOB_ORDERINGS = ["-created_at", "created_at", "name", "-name"] as const;

export type JobOrdering = (typeof JOB_ORDERINGS)[number];

/** What the API uses when no ordering is given. */
export const DEFAULT_ORDERING: JobOrdering = "-created_at";

export const ORDERING_LABELS: Record<JobOrdering, string> = {
  "-created_at": "Newest",
  created_at: "Oldest",
  name: "Name A–Z",
  "-name": "Name Z–A",
};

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

/** One entry of a job's status history. */
export interface JobStatusEntry {
  id: number;
  status_type: StatusType;
  /** ISO-8601, UTC */
  timestamp: string;
}

/** One page of the list. `next` and `previous` are relative URLs, to be fetched as they are. */
export interface JobsPage {
  next: string | null;
  previous: string | null;
  results: Job[];
  /**
   * Only with `search`: the job the text names by ID ("59", "#59", "ID 59"), on the first page, or
   * null. It is never also in `results`.
   */
  id_match?: Job | null;
}

/** What identifies a job list. An absent field means the default: every status, newest first. */
export interface JobListParams {
  status?: StatusType;
  ordering?: JobOrdering;
}
