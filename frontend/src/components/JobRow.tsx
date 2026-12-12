import { memo } from "react";
import { useDeleteJob } from "../hooks/useDeleteJob.ts";
import { useRowMutation } from "../hooks/useRowMutation.ts";
import { useUpdateJobStatus } from "../hooks/useUpdateJobStatus.ts";
import type { Job } from "../types/job.ts";
import { DeleteButton } from "./DeleteButton.tsx";
import styles from "./JobRow.module.css";
import { RelativeTime } from "./RelativeTime.tsx";
import { StatusIcon } from "./StatusIcon.tsx";
import { StatusSelect } from "./StatusSelect.tsx";

interface JobRowProps {
  job: Job;
  now: number;
  onDeleted: (job: Job) => void;
}

/** Contents of one list item. Memoized because the list re-renders while scrolling. */
export const JobRow = memo(function JobRow({ job, now, onDeleted }: JobRowProps) {
  const updateStatus = useUpdateJobStatus(job);
  const deleteJob = useDeleteJob(job, onDeleted);
  const { isPending, isDeleting, errorMessage } = useRowMutation(job.id);

  return (
    <div className={styles.row}>
      <StatusIcon status={job.current_status} />
      <span className={styles.name} title={job.name}>
        {job.name}
      </span>
      <span className={styles.status}>
        <StatusSelect
          jobName={job.name}
          status={job.current_status}
          isPending={isPending}
          onChange={(status) => updateStatus.mutate(status)}
        />
      </span>
      <span className={styles.time}>
        <RelativeTime iso={job.created_at} now={now} />
      </span>
      <span className={styles.actions}>
        <DeleteButton
          jobName={job.name}
          isDeleting={isDeleting}
          isBusy={isPending}
          onDelete={() => deleteJob.mutate()}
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
