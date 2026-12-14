import { memo } from "react";
import { Link, useLocation } from "react-router";
import { useDeleteJob } from "../hooks/useDeleteJob.ts";
import { useRowMutation } from "../hooks/useRowMutation.ts";
import { useUpdateJobStatus } from "../hooks/useUpdateJobStatus.ts";
import type { Job } from "../types/job.ts";
import { listLinkState } from "../utils/listLink.ts";
import { DeleteJobButton } from "./DeleteJobButton.tsx";
import styles from "./JobRow.module.css";
import { StatusIcon } from "./StatusIcon.tsx";
import { StatusMenu } from "./StatusMenu.tsx";
import { RelativeTime } from "./Time.tsx";

interface JobRowProps {
  job: Job;
  now: number;
}

/** Contents of one list item. Memoized because the list re-renders while scrolling. */
export const JobRow = memo(function JobRow({ job, now }: JobRowProps) {
  const updateStatus = useUpdateJobStatus(job);
  const deleteJob = useDeleteJob(job);
  const { isPending, isDeleting, errorMessage } = useRowMutation(job.id);

  const location = useLocation();

  return (
    <div className={styles.row}>
      <span className={styles.icon}>
        <StatusIcon status={job.current_status} />
      </span>
      <Link
        to={`/jobs/${job.id}`}
        state={listLinkState(location)}
        className={styles.name}
        title={job.name}
      >
        {job.name}
      </Link>
      <p className={styles.meta}>
        ID {job.id} · created <RelativeTime iso={job.created_at} now={now} />
      </p>
      <span className={styles.status}>
        <StatusMenu
          jobName={job.name}
          status={job.current_status}
          isPending={isPending}
          onChange={(status) => updateStatus.mutate(status)}
        />
      </span>
      <span className={styles.delete}>
        <DeleteJobButton
          jobName={job.name}
          isBlocked={isPending}
          isDeleting={isDeleting}
          onConfirm={() => deleteJob.mutate()}
        />
      </span>
      {errorMessage && (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
});
