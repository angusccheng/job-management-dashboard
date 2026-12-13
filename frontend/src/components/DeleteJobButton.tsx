import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Trash2 } from "lucide-react";
import { Button } from "./Button.tsx";
import styles from "./DeleteJobButton.module.css";
import { IconButton } from "./IconButton.tsx";

interface DeleteJobButtonProps {
  jobName: string;
  /** A change to this job is being saved: the button can't be used until it has finished. */
  isBlocked: boolean;
  /** The delete itself is being saved: the button shows a spinner. */
  isDeleting: boolean;
  onConfirm: () => void;
}

/**
 * The trash button, and the dialog that asks before deleting. Focus starts on Cancel, so pressing
 * Enter twice can't delete a job; Escape cancels, and focus goes back to the trash button.
 */
export function DeleteJobButton({
  jobName,
  isBlocked,
  isDeleting,
  onConfirm,
}: DeleteJobButtonProps) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <IconButton
          icon={Trash2}
          label={`Delete ${jobName}`}
          tooltip="Delete"
          variant="delete"
          isLoading={isDeleting}
          aria-disabled={isBlocked}
          onClick={(event) => {
            // Stops the dialog from opening.
            if (isBlocked) event.preventDefault();
          }}
        />
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay} />
        <AlertDialog.Content className={styles.dialog}>
          <AlertDialog.Title className={styles.title}>Delete {jobName}?</AlertDialog.Title>
          <AlertDialog.Description className={styles.description}>
            This also deletes its status history.
          </AlertDialog.Description>
          <div className={styles.actions}>
            <AlertDialog.Cancel asChild>
              <Button>Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={onConfirm}>
                Delete
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
