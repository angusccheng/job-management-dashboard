import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createJob } from "../api/jobs.ts";
import { prependJob, updateJobLists } from "./jobsCache.ts";
import { useToast } from "./useToast.ts";

export function useCreateJob() {
  const queryClient = useQueryClient();
  const showToast = useToast();
  return useMutation({
    mutationFn: createJob,
    onSuccess: async (job) => {
      await updateJobLists(queryClient, (data) => prependJob(data, job));
      showToast("Job created", job.name);
    },
  });
}
