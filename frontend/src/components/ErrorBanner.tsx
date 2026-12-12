import { TriangleAlert } from "lucide-react";
import { Button } from "./Button.tsx";
import styles from "./ErrorBanner.module.css";

interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry: () => void;
}

export function ErrorBanner({ title, message, onRetry }: ErrorBannerProps) {
  return (
    <div className={styles.banner} role="alert">
      <TriangleAlert className={styles.icon} size={18} aria-hidden="true" />
      <div className={styles.text}>
        <p className={styles.title}>{title}</p>
        <p>{message}</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
