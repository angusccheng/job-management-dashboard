import {
  Circle,
  CircleCheck,
  CircleSlash,
  CircleX,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import type { StatusType } from "../types/job.ts";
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
  return <Icon className={styles.icon} data-status={status} size={18} aria-hidden="true" />;
}
