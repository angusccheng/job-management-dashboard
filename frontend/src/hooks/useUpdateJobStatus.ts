import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateJobStatus } from "../api/jobs.ts";
import { type Job, STATUS_LABELS, type StatusType } from "../types/job.ts";
import { editJob, jobsKeys, refetchOtherLists } from "./jobsCache.ts";
import { useToast } from "./useToast.ts";

/**
 * Optimistic status change for one job.
 *
 * The callbacks are options of the mutation, not of `mutate()`, because they must also run if
 * the virtualized row has been scrolled out of view (unmounted) by the time the request ends.
 */
export function useUpdateJobStatus(job: Job) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  function write(changes: Partial<Job>): Promise<void> {
    return editJob(queryClient, job.id, changes);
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
    // Restore this job only. A snapshot of the whole list would also undo changes to other rows.
    onError: (_error, _status, context) =>
      context && write({ current_status: context.previousStatus }),
    // After a failure too: onMutate may have cancelled the refetch of an earlier change.
    onSettled: () => {
      // The history has a new entry. If the change failed, the job itself may be gone.
      void queryClient.invalidateQueries({ queryKey: jobsKeys.job(job.id) });

      // While another change is being saved, a refetch would show that job's old status again.
      // The last change to finish refetches for all of them. This one still counts as running.
      const running = queryClient.isMutating({
        predicate: ({ options }) => options.mutationKey?.at(-1) === "status",
      });
      if (running === 1) refetchOtherLists(queryClient);
    },
  });
}
