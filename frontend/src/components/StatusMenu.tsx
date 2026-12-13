import { ChevronDown } from "lucide-react";
import { useId } from "react";
import { JOB_STATUSES, STATUS_LABELS, type StatusType } from "../types/job.ts";
import { RadioMenu } from "./RadioMenu.tsx";
import { StatusBadge } from "./StatusBadge.tsx";
import { StatusIcon } from "./StatusIcon.tsx";
import styles from "./StatusMenu.module.css";

const OPTIONS = JOB_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
  icon: <StatusIcon status={status} />,
}));

interface StatusMenuProps {
  jobName: string;
  status: StatusType;
  /** A change to this job is being saved. */
  isPending: boolean;
  onChange: (status: StatusType) => void;
}

/** The status pill, which opens a menu for changing the status. */
export function StatusMenu({ jobName, status, isPending, onChange }: StatusMenuProps) {
  const badgeId = useId();
  return (
    <RadioMenu
      options={OPTIONS}
      value={status}
      onSelect={onChange}
      isBlocked={isPending}
      className={styles.trigger}
      aria-label={`Status for ${jobName}`}
      // The label replaces the pill's text for screen readers, so add the status back.
      aria-describedby={badgeId}
      aria-disabled={isPending}
      // "true" until the server has answered, although the pill already shows the new status.
      aria-busy={isPending}
    >
      <StatusBadge id={badgeId} status={status}>
        <ChevronDown size={14} aria-hidden="true" />
      </StatusBadge>
    </RadioMenu>
  );
}
