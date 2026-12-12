import { ChevronDown } from "lucide-react";
import type { ChangeEvent } from "react";
import { JOB_STATUSES, STATUS_LABELS, type StatusType } from "../types/job.ts";
import { StatusBadge } from "./StatusBadge.tsx";
import styles from "./StatusSelect.module.css";

interface StatusSelectProps {
  jobName: string;
  status: StatusType;
  isPending: boolean;
  onChange: (status: StatusType) => void;
}

function isStatus(value: string): value is StatusType {
  return (JOB_STATUSES as readonly string[]).includes(value);
}

/** The status pill, which is also the control for changing the status. */
export function StatusSelect({ jobName, status, isPending, onChange }: StatusSelectProps) {
  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const { value } = event.target;
    if (!isPending && isStatus(value)) {
      onChange(value);
    }
  }

  return (
    <span className={styles.wrapper}>
      <select
        className={styles.select}
        aria-label={`Status for ${jobName}`}
        // Not `disabled`, which would drop keyboard focus each time a change is saved.
        aria-disabled={isPending}
        value={status}
        onChange={handleChange}
      >
        {JOB_STATUSES.map((option) => (
          <option key={option} value={option}>
            {STATUS_LABELS[option]}
          </option>
        ))}
      </select>
      {/* Hidden from screen readers because the select already announces the status. */}
      <span className={styles.badge} aria-hidden="true">
        <StatusBadge status={status}>
          <ChevronDown size={14} aria-hidden="true" />
        </StatusBadge>
      </span>
    </span>
  );
}
