/**
 * "59", "#59" or "ID 59" (any case, optional space): the search names a job by its ID. The same rule
 * as the backend's (`jobs/filters.py`): ASCII digits only, at most 18 of them.
 */
const JOB_ID_TERM = /^(?:#|id)?\s*[0-9]{1,18}$/i;

export function looksLikeJobId(term: string): boolean {
  return JOB_ID_TERM.test(term.trim());
}
