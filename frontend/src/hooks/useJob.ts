import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchJob, fetchJobStatuses } from "../api/jobs.ts";
import { findLoadedJob, jobsKeys } from "./jobsCache.ts";

/** One job. Starts with what the list already knows, if anything, and loads the latest anyway. */
export function useJob(id: number) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: jobsKeys.detail(id),
    queryFn: ({ signal }) => fetchJob(id, signal),
    initialData: () => findLoadedJob(queryClient, id),
  });
}

/** A job's status history, newest first. */
export function useJobStatuses(id: number) {
  return useQuery({
    queryKey: jobsKeys.statuses(id),
    queryFn: ({ signal }) => fetchJobStatuses(id, signal),
  });
}
