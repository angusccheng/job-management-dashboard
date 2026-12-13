import { useJobStatuses } from "../hooks/useJob.ts";
import { ACTIVE_STATUSES, type JobStatusEntry, STATUS_LABELS } from "../types/job.ts";
import { formatDuration, formatElapsed, formatRelativeTime } from "../utils/time.ts";
import { ErrorBanner } from "./ErrorBanner.tsx";
import { JobListSkeleton } from "./JobListSkeleton.tsx";
import styles from "./StatusHistory.module.css";
import { StatusIcon } from "./StatusIcon.tsx";
import { DateTime } from "./Time.tsx";

/** How long the job had a status, or for the latest one, how long so far or when it ended. */
function describeTime(entry: JobStatusEntry, next: JobStatusEntry | undefined, now: number) {
  if (next) return formatDuration(Date.parse(next.timestamp) - Date.parse(entry.timestamp));
  if (ACTIVE_STATUSES.includes(entry.status_type)) {
    return `for ${formatElapsed(entry.timestamp, now)} so far`;
  }
  return formatRelativeTime(entry.timestamp, now);
}

/** Every status the job has had, newest first. */
export function StatusHistory({ jobId, now }: { jobId: number; now: number }) {
  const { data: entries, error, isPending, isFetching, refetch } = useJobStatuses(jobId);

  return (
    <>
      {error && (
        <ErrorBanner
          title="Couldn't load the status history"
          message={error.message}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      )}
      {isPending && <JobListSkeleton rows={2} />}
      {entries && (
        // Safari drops list semantics from lists styled with list-style: none.
        <ol className={styles.timeline} role="list" aria-label="Status history">
          {entries.map((entry, index) => (
            <li key={entry.id} className={styles.entry}>
              <StatusIcon status={entry.status_type} />
              <p>
                <strong>{STATUS_LABELS[entry.status_type]}</strong>
                {` · ${describeTime(entry, entries[index - 1], now)}`}
              </p>
              <p className={styles.timestamp}>
                <DateTime iso={entry.timestamp} />
              </p>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
