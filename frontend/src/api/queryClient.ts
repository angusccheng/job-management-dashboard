import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./client.ts";

const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 500;

/** Retry a failed read once. A 4xx would fail the same way again, so it is never retried. */
function shouldRetry(failureCount: number, error: Error): boolean {
  const isClientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return failureCount < MAX_RETRIES && !isClientError;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        retryDelay: RETRY_DELAY_MS,
        // The default ("online") silently pauses requests while offline. Fail visibly instead.
        networkMode: "always",
        // Refetching an infinite list reloads every loaded page, too much for a tab switch.
        refetchOnWindowFocus: false,
      },
      mutations: { networkMode: "always" },
    },
  });
}
