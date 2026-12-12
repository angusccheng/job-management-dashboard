import { Inbox } from "lucide-react";
import styles from "./EmptyState.module.css";

export function EmptyState() {
  return (
    <div className={styles.empty}>
      <Inbox size={28} strokeWidth={1.5} aria-hidden="true" />
      <p className={styles.title}>No jobs yet</p>
      <p>Enter a name above to create your first job.</p>
    </div>
  );
}
