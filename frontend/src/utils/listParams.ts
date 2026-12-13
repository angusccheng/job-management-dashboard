import {
  DEFAULT_ORDERING,
  JOB_ORDERINGS,
  JOB_STATUSES,
  type JobListParams,
} from "../types/job.ts";

/**
 * Reads a view from the page's query string. The page and the API use the same parameter names.
 * Unknown values are ignored, so a mistyped link shows a list instead of the API's 400 error.
 */
export function parseListParams(query: URLSearchParams): JobListParams {
  const params: JobListParams = {};
  const status = JOB_STATUSES.find((option) => option === query.get("status"));
  const ordering = JOB_ORDERINGS.find((option) => option === query.get("ordering"));
  if (status) params.status = status;
  // The default is left out, so that each view has exactly one URL and one cache entry.
  if (ordering && ordering !== DEFAULT_ORDERING) params.ordering = ordering;
  return params;
}

/** The opposite: "?status=FAILED&ordering=name", or "" for the default view. */
export function listSearch({ status, ordering }: JobListParams): string {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (ordering && ordering !== DEFAULT_ORDERING) query.set("ordering", ordering);
  return query.size > 0 ? `?${query.toString()}` : "";
}
