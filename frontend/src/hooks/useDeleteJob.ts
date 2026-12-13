import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client.ts";
import { deleteJob } from "../api/jobs.ts";
import type { Job } from "../types/job.ts";
import { jobsKeys, removeJob, updateJobLists } from "./jobsCache.ts";
import { useToast } from "./useToast.ts";

/** Deletes a job. Not optimistic: the row stays until the server confirms. */
export function useDeleteJob(job: Job, onDeleted: (job: Job) => void) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  return useMutation({
    mutationKey: [...jobsKeys.row(job.id), "delete"],
    mutationFn: async () => {
      try {
        await deleteJob(job.id);
      } catch (error) {
        // Already gone, e.g. deleted in another tab: that is what the user asked for.
        if (!(error instanceof ApiError && error.status === 404)) {
          throw error;
        }
      }
    },
    onSuccess: async () => {
      await updateJobLists(queryClient, (data) => removeJob(data, job.id));
      onDeleted(job);
      showToast("Job deleted", job.name);
    },
  });
}
