import type { ReactNode } from "react";
import { STATUS_LABELS, type StatusType } from "../types/job.ts";
import styles from "./StatusBadge.module.css";

interface StatusBadgeProps {
  status: StatusType;
  /** Optional trailing content, e.g. the chevron in StatusSelect. */
  children?: ReactNode;
}

/** The status as a tinted pill with its name in text. */
export function StatusBadge({ status, children }: StatusBadgeProps) {
  return (
    // The test id is needed because the same text also appears in the select's options.
    <span className={styles.badge} data-status={status} data-testid="status-badge">
      {STATUS_LABELS[status]}
      {children}
    </span>
  );
}
