import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Button } from "./Button.tsx";
import styles from "./DeleteButton.module.css";

interface DeleteButtonProps {
  jobName: string;
  isDeleting: boolean;
  /** Another change to the same job is in progress. */
  isBusy: boolean;
  onDelete: () => void;
}

/** Two-step delete: "Delete", then "Confirm?" or "Cancel". */
export function DeleteButton({ jobName, isDeleting, isBusy, onDelete }: DeleteButtonProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // The focused button disappears when the confirm step closes, so hand focus back.
  useEffect(() => {
    if (wasConfirming.current && !isConfirming) {
      deleteRef.current?.focus();
    }
    wasConfirming.current = isConfirming;
  }, [isConfirming]);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      setIsConfirming(false);
    }
  }

  function handleConfirm() {
    setIsConfirming(false);
    onDelete();
  }

  if (isConfirming) {
    return (
      <span className={styles.confirm} data-confirming onKeyDown={handleKeyDown}>
        <Button variant="danger" autoFocus onClick={handleConfirm}>
          Confirm?<span className="visually-hidden"> Delete {jobName}</span>
        </Button>
        {/* Cancel sits where Delete was, so a double-click on Delete cannot delete the job. */}
        <Button variant="ghost" onClick={() => setIsConfirming(false)}>
          Cancel
        </Button>
      </span>
    );
  }

  return (
    <Button
      ref={deleteRef}
      variant="ghost"
      aria-disabled={isBusy}
      onClick={() => {
        if (!isBusy) setIsConfirming(true);
      }}
    >
      {isDeleting ? "Deleting…" : "Delete"}
      <span className="visually-hidden"> {jobName}</span>
    </Button>
  );
}
