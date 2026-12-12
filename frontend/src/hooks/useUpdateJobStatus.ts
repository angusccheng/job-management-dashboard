import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateJobStatus } from "../api/jobs.ts";
import type { Job, StatusType } from "../types/job.ts";
import { jobsKeys, patchJob, updateJobLists } from "./jobsCache.ts";

/**
 * Optimistic status change for one row.
 *
 * The callbacks are options of the mutation, not of `mutate()`, because they must also run if
 * the virtualized row has been scrolled out of view (unmounted) by the time the request ends.
 */
export function useUpdateJobStatus(job: Job) {
  const queryClient = useQueryClient();

  function write(changes: Partial<Job>): Promise<void> {
    return updateJobLists(queryClient, (data) => patchJob(data, job.id, changes));
  }

  return useMutation({
    mutationKey: [...jobsKeys.row(job.id), "status"],
    mutationFn: (status: StatusType) => updateJobStatus(job.id, status),
    onMutate: async (status) => {
      const previousStatus = job.current_status;
      await write({ current_status: status });
      return { previousStatus };
    },
    onSuccess: (updatedJob) => write(updatedJob),
    // Restore this row only. A snapshot of the whole list would also undo changes to other rows.
    onError: (_error, _status, context) =>
      context && write({ current_status: context.previousStatus }),
  });
}
