import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { searchJobs } from "../api/jobs.ts";
import { jobsKeys } from "./jobsCache.ts";
import { useDebouncedValue } from "./useDebouncedValue.ts";

/** Shorter terms match too much to be useful, and every key press would send a request. */
export const SEARCH_MIN_LENGTH = 3;
export const SEARCH_LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 200;

/**
 * Searches job names once the term has stopped changing for a moment. While a new term loads, the
 * results for the previous one stay on screen, so the list doesn't flash empty on every key.
 */
export function useJobSearch(input: string, enabled: boolean) {
  const term = input.trim();
  const debouncedTerm = useDebouncedValue(term, SEARCH_DEBOUNCE_MS);
  const isLongEnough = term.length >= SEARCH_MIN_LENGTH;

  const query = useQuery({
    queryKey: jobsKeys.search(debouncedTerm),
    queryFn: ({ signal }) => searchJobs(debouncedTerm, SEARCH_LIMIT, signal),
    enabled: enabled && isLongEnough && debouncedTerm.length >= SEARCH_MIN_LENGTH,
    placeholderData: keepPreviousData,
    // Statuses change, so a search is never answered from an earlier one.
    gcTime: 0,
  });

  return {
    term,
    isLongEnough,
    results: isLongEnough ? query.data?.results : undefined,
    hasMore: Boolean(query.data?.next),
    /** The results shown are for the term as typed now, so Enter opens what the user sees. */
    isCurrent: query.data !== undefined && !query.isPlaceholderData && debouncedTerm === term,
    isFetching: query.isFetching,
    error: query.error,
    retry: () => void query.refetch(),
  };
}
