import type { ReactNode } from "react";
import { STATUS_LABELS, type StatusType } from "../types/job.ts";
import styles from "./StatusBadge.module.css";

interface StatusBadgeProps {
  status: StatusType;
  id?: string;
  /** Optional trailing content, e.g. the chevron in StatusMenu. */
  children?: ReactNode;
}

/** The status as a tinted pill with its name in text. */
export function StatusBadge({ status, id, children }: StatusBadgeProps) {
  return (
    <span id={id} className={styles.badge} data-status={status} data-testid="status-badge">
      {STATUS_LABELS[status]}
      {children}
    </span>
  );
}
