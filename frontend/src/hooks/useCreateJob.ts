import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createJob } from "../api/jobs.ts";
import { editJobLists, prependJob, refetchOtherLists } from "./jobsCache.ts";
import { useToast } from "./useToast.ts";

export function useCreateJob() {
  const queryClient = useQueryClient();
  const showToast = useToast();
  return useMutation({
    mutationFn: createJob,
    onSuccess: async (job) => {
      await editJobLists(queryClient, (data) => prependJob(data, job), "default");
      refetchOtherLists(queryClient);
      showToast("Job created", job.name);
    },
  });
}
