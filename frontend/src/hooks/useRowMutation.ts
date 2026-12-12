import { useMutationState } from "@tanstack/react-query";
import { jobsKeys } from "./jobsCache.ts";

interface RowMutation {
  isPending: boolean;
  errorMessage: string | null;
}

/**
 * State of the latest status change or delete of a job. It is read from the mutation cache, not
 * from the row's own hooks, so it survives the row being unmounted and remounted by scrolling.
 */
export function useRowMutation(jobId: number): RowMutation {
  const mutations = useMutationState({
    filters: { mutationKey: jobsKeys.row(jobId) },
    select: ({ state }) => ({
      isPending: state.status === "pending",
      errorMessage: state.error?.message ?? null,
    }),
  });
  return mutations.at(-1) ?? { isPending: false, errorMessage: null };
}
