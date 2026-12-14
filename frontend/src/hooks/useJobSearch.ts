import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { searchJobs } from "../api/jobs.ts";
import { looksLikeJobId } from "../utils/searchTerm.ts";
import { jobsKeys } from "./jobsCache.ts";
import { useDebouncedValue } from "./useDebouncedValue.ts";

/** Shorter text matches too much to be useful, and every key press would send a request. */
export const SEARCH_MIN_LENGTH = 3;
export const SEARCH_LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 200;

/** Text from 3 characters, or a job's ID ("59", "#59", "ID 59") from its first digit. */
function canSearch(term: string): boolean {
  return term.length >= SEARCH_MIN_LENGTH || looksLikeJobId(term);
}

/**
 * Searches job names, and IDs, once the term has stopped changing for a moment. While a new term
 * loads, the results for the previous one stay on screen, so the list doesn't flash empty on every
 * key.
 */
export function useJobSearch(input: string, enabled: boolean) {
  const term = input.trim();
  const debouncedTerm = useDebouncedValue(term, SEARCH_DEBOUNCE_MS);
  const isSearchable = canSearch(term);

  const query = useQuery({
    queryKey: jobsKeys.search(debouncedTerm),
    queryFn: ({ signal }) => searchJobs(debouncedTerm, SEARCH_LIMIT, signal),
    enabled: enabled && isSearchable && canSearch(debouncedTerm),
    placeholderData: keepPreviousData,
    // Statuses change, so a search is never answered from an earlier one.
    gcTime: 0,
  });

  return {
    term,
    isSearchable,
    /** The name matches, newest first. */
    results: isSearchable ? query.data?.results : undefined,
    /** The job whose ID the term names, shown before the name matches. */
    idMatch: isSearchable ? (query.data?.id_match ?? null) : null,
    hasMore: Boolean(query.data?.next),
    /** The results shown are for the term as typed now, so Enter opens what the user sees. */
    isCurrent: query.data !== undefined && !query.isPlaceholderData && debouncedTerm === term,
    isFetching: query.isFetching,
    error: query.error,
    retry: () => void query.refetch(),
  };
}
