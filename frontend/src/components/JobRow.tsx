import { Trash2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { useDeleteJob } from "../hooks/useDeleteJob.ts";
import { useRowMutation } from "../hooks/useRowMutation.ts";
import { useUpdateJobStatus } from "../hooks/useUpdateJobStatus.ts";
import type { Job } from "../types/job.ts";
import { DeleteConfirm } from "./DeleteConfirm.tsx";
import { IconButton } from "./IconButton.tsx";
import styles from "./JobRow.module.css";
import { RelativeTime } from "./RelativeTime.tsx";
import { StatusIcon } from "./StatusIcon.tsx";
import { StatusMenu } from "./StatusMenu.tsx";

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

  const [isConfirming, setIsConfirming] = useState(false);
  const wasConfirming = useRef(false);
  const deleteRef = useRef<HTMLButtonElement>(null);

  // The focused button disappears when the confirm step closes, so hand focus back to delete.
  useEffect(() => {
    if (wasConfirming.current && !isConfirming) {
      deleteRef.current?.focus();
    }
    wasConfirming.current = isConfirming;
  }, [isConfirming]);

  return (
    <div className={styles.row} data-confirming={isConfirming || undefined}>
      <StatusIcon status={job.current_status} />
      <span className={styles.name} title={job.name}>
        {job.name}
      </span>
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
