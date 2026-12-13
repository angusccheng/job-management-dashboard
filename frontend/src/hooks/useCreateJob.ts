import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createJob } from "../api/jobs.ts";
import { editJobLists, prependJob, refetchOtherLists } from "./jobsCache.ts";
import { showToast } from "../components/Toast.tsx";

export function useCreateJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createJob,
    onSuccess: async (job) => {
      await editJobLists(queryClient, (data) => prependJob(data, job), "default");
      refetchOtherLists(queryClient);
      showToast("Job created", job.name);
    },
  });
}
