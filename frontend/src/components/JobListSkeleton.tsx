import styles from "./JobListSkeleton.module.css";

/** Placeholder rows. Hidden from screen readers: JobsPage announces loading instead. */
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
