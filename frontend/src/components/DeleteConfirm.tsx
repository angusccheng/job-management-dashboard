import { Check, X } from "lucide-react";
import { type KeyboardEvent, useId } from "react";
import styles from "./DeleteConfirm.module.css";
import { IconButton } from "./IconButton.tsx";

interface DeleteConfirmProps {
  jobName: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Second step of deleting a job. Focus starts on Confirm; Escape cancels. */
export function DeleteConfirm({ jobName, onConfirm, onCancel }: DeleteConfirmProps) {
  const questionId = useId();

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      onCancel();
    } else if (event.repeat) {
      // Holding Enter down on the delete button must not also press Confirm.
      event.preventDefault();
    }
  }

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-labelledby={questionId}
      onKeyDown={handleKeyDown}
    >
      <span id={questionId} className={styles.question}>
        Delete this job?
      </span>
      <IconButton
        icon={Check}
        label={`Confirm delete ${jobName}`}
        variant="danger"
        autoFocus
        onClick={onConfirm}
      />
      {/* Cancel sits where the trash was, so a double-click there cannot delete the job. */}
      <IconButton icon={X} label="Cancel" onClick={onCancel} />
    </div>
  );
}
