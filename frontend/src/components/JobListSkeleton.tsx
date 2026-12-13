import styles from "./JobListSkeleton.module.css";

/**
 * Placeholder rows, for the list, a job's page and its history. Hidden from screen readers: the
 * pages announce loading with useAnnounceLoading instead.
 */
export function JobListSkeleton({ rows }: { rows: number }) {
  return (
    <div className={styles.skeleton} aria-hidden="true" data-testid="job-list-skeleton">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.row}>
          <span className={styles.icon} />
          <span className={styles.name} />
          <span className={styles.block} />
        </div>
      ))}
    </div>
  );
}
