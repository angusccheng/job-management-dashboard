import {
  Circle,
  CircleCheck,
  CircleSlash,
  CircleX,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import type { StatusType } from "../types/job.ts";
import spinnerStyles from "./Spinner.module.css";
import styles from "./StatusIcon.module.css";

const ICONS: Record<StatusType, LucideIcon> = {
  PENDING: Circle,
  RUNNING: LoaderCircle,
  COMPLETED: CircleCheck,
  FAILED: CircleX,
  CANCELLED: CircleSlash,
};

/** Decorative: the status is always written out next to it (see StatusBadge). */
export function StatusIcon({ status }: { status: StatusType }) {
  const Icon = ICONS[status];
  // A running job's icon turns. Where it is only a label (the filter, older history entries),
  // the parent's CSS stops it.
  const className = status === "RUNNING" ? `${styles.icon} ${spinnerStyles.spinner}` : styles.icon;
  return <Icon className={className} data-status={status} size={18} aria-hidden="true" />;
}
