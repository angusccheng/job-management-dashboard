import { TriangleAlert } from "lucide-react";
import { Button } from "./Button.tsx";
import styles from "./ErrorBanner.module.css";
import { Spinner } from "./Spinner.tsx";

interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry: () => void;
  /** A retry is running: the button turns its spinner and ignores clicks. */
  isRetrying?: boolean;
}

export function ErrorBanner({ title, message, onRetry, isRetrying = false }: ErrorBannerProps) {
  return (
    <div className={styles.banner} role="alert">
      <TriangleAlert className={styles.icon} size={18} aria-hidden="true" />
      <div className={styles.text}>
        <p className={styles.title}>{title}</p>
        <p>{message}</p>
      </div>
      <Button
        aria-busy={isRetrying}
        aria-disabled={isRetrying}
        onClick={() => {
          if (!isRetrying) onRetry();
        }}
      >
        {isRetrying && <Spinner />}
        Retry
      </Button>
    </div>
  );
}
