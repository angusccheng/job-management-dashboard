import { useMutationState } from "@tanstack/react-query";
import { jobsKeys } from "./jobsCache.ts";

interface RowMutation {
  isPending: boolean;
  isDeleting: boolean;
  errorMessage: string | null;
}

const IDLE: RowMutation = { isPending: false, isDeleting: false, errorMessage: null };

/**
 * State of the latest status change or delete of a job. It is read from the mutation cache, not
 * from the row's own hooks, so it survives the row being unmounted and remounted by scrolling.
 */
export function useRowMutation(jobId: number): RowMutation {
  const mutations = useMutationState({
    filters: { mutationKey: jobsKeys.row(jobId) },
    select: ({ state, options }): RowMutation => {
      const isPending = state.status === "pending";
      const isDelete = options.mutationKey?.at(-1) === "delete";
      const prefix = isDelete ? "Couldn't delete this job." : "Couldn't change the status.";
      return {
        isPending,
        isDeleting: isPending && isDelete,
        errorMessage: state.error ? `${prefix} ${state.error.message}` : null,
      };
    },
  });
  return mutations.at(-1) ?? IDLE;
}
