import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createJob } from "../api/jobs.ts";
import { prependJob, updateJobLists } from "./jobsCache.ts";

export function useCreateJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createJob,
    onSuccess: (job) => updateJobLists(queryClient, (data) => prependJob(data, job)),
  });
}
