import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateJobStatus } from "../api/jobs.ts";
import { type Job, STATUS_LABELS, type StatusType } from "../types/job.ts";
import { jobsKeys, patchJob, updateJobLists } from "./jobsCache.ts";
import { useToast } from "./useToast.ts";

/**
 * Optimistic status change for one row.
 *
 * The callbacks are options of the mutation, not of `mutate()`, because they must also run if
 * the virtualized row has been scrolled out of view (unmounted) by the time the request ends.
 */
export function useUpdateJobStatus(job: Job) {
  const queryClient = useQueryClient();
  const showToast = useToast();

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
    onSuccess: async (updatedJob) => {
      await write(updatedJob);
      showToast(`Marked as ${STATUS_LABELS[updatedJob.current_status]}`, updatedJob.name);
    },
    // Restore this row only. A snapshot of the whole list would also undo changes to other rows.
    onError: (_error, _status, context) =>
      context && write({ current_status: context.previousStatus }),
  });
}
