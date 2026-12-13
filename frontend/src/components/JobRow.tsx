import { Trash2 } from "lucide-react";
import { memo } from "react";
import { Link, useLocation } from "react-router";
import { useConfirmStep } from "../hooks/useConfirmStep.ts";
import { useDeleteJob } from "../hooks/useDeleteJob.ts";
import { useRowMutation } from "../hooks/useRowMutation.ts";
import { useUpdateJobStatus } from "../hooks/useUpdateJobStatus.ts";
import type { Job } from "../types/job.ts";
import { listLinkState } from "../utils/listLink.ts";
import { DeleteConfirm } from "./DeleteConfirm.tsx";
import { IconButton } from "./IconButton.tsx";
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

  const { isConfirming, setIsConfirming, deleteRef } = useConfirmStep();
  const location = useLocation();

  return (
    <div className={styles.row} data-confirming={isConfirming || undefined}>
      <StatusIcon status={job.current_status} />
      <Link
        to={`/jobs/${job.id}`}
        state={listLinkState(location)}
        className={styles.name}
        title={job.name}
      >
        {job.name}
      </Link>
      {isConfirming ? (
        <div className={styles.confirm}>
          <DeleteConfirm
            jobName={job.name}
            onCancel={() => setIsConfirming(false)}
            onConfirm={() => {
              setIsConfirming(false);
              deleteJob.mutate();
            }}
          />
        </div>
      ) : (
        <>
          <span className={styles.status}>
            <StatusMenu
              jobName={job.name}
              status={job.current_status}
              isPending={isPending}
              onChange={(status) => updateStatus.mutate(status)}
            />
          </span>
          <span className={styles.time}>
            <RelativeTime iso={job.created_at} now={now} />
          </span>
          <IconButton
            ref={deleteRef}
            icon={Trash2}
            label={`Delete ${job.name}`}
            tooltip="Delete"
            variant="delete"
            isLoading={isDeleting}
            aria-disabled={isPending}
            onClick={() => {
              if (!isPending) setIsConfirming(true);
            }}
          />
        </>
      )}
      {errorMessage && (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
});
