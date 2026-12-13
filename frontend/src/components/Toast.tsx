import { Check, X } from "lucide-react";
import { toast, Toaster as SonnerToaster } from "sonner";
import { IconButton } from "./IconButton.tsx";
import styles from "./Toast.module.css";

const TOAST_DURATION_MS = 4000;

/**
 * Shows "{action} · {jobName}" for a few seconds. For actions that succeeded: errors are shown
 * where they happened instead.
 *
 * Sonner's list is a polite live region, so each toast is announced once, with the full name.
 * The name is shortened on screen by CSS only.
 */
export function showToast(action: string, jobName: string): void {
  toast.custom((id) => <ToastCard id={id} action={action} jobName={jobName} />, {
    duration: TOAST_DURATION_MS,
    testId: "toast",
  });
}

interface ToastCardProps {
  id: string | number;
  action: string;
  jobName: string;
}

function ToastCard({ id, action, jobName }: ToastCardProps) {
  return (
    <div className={styles.toast}>
      <Check className={styles.icon} size={18} aria-hidden="true" />
      <p className={styles.message}>
        <strong>{action}</strong>
        {` · ${jobName}`}
      </p>
      <IconButton icon={X} label="Dismiss" onClick={() => toast.dismiss(id)} />
    </div>
  );
}

/**
 * Where toasts appear: a deck at the bottom right, newest in front, which fans out on hover.
 * Every toast has the same width; on narrow screens, the width of the screen.
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      offset={16}
      mobileOffset={16}
      gap={8}
      className={styles.toaster}
      toastOptions={{ unstyled: true, className: styles.item }}
    />
  );
}
