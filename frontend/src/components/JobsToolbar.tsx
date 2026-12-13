import { ArrowUpDown, ChevronDown } from "lucide-react";
import { Link, useNavigate } from "react-router";
import {
  DEFAULT_ORDERING,
  JOB_ORDERINGS,
  JOB_STATUSES,
  type JobListParams,
  type JobOrdering,
  ORDERING_LABELS,
  STATUS_LABELS,
} from "../types/job.ts";
import { listSearch } from "../utils/listParams.ts";
import styles from "./JobsToolbar.module.css";
import { RadioMenu } from "./RadioMenu.tsx";
import { StatusIcon } from "./StatusIcon.tsx";

const ORDERING_OPTIONS = JOB_ORDERINGS.map((ordering) => ({
  value: ordering,
  label: ORDERING_LABELS[ordering],
}));

/** Status filter and sort order. Both live in the URL, so a view can be reloaded and shared. */
export function JobsToolbar({ params }: { params: JobListParams }) {
  const navigate = useNavigate();
  const ordering = params.ordering ?? DEFAULT_ORDERING;

  function handleSort(newOrdering: JobOrdering) {
    const search = listSearch({ ...params, ordering: newOrdering });
    void navigate({ pathname: "/", search }, { preventScrollReset: true });
  }

  return (
    <div className={styles.toolbar}>
      <nav className={styles.chips} aria-label="Filter by status">
        {[undefined, ...JOB_STATUSES].map((status) => (
          <Link
            key={status ?? "ALL"}
            to={{ pathname: "/", search: listSearch({ ...params, status }) }}
            preventScrollReset
            className={styles.chip}
            aria-current={status === params.status ? "true" : undefined}
          >
            {status && <StatusIcon status={status} />}
            {status ? STATUS_LABELS[status] : "All"}
          </Link>
        ))}
      </nav>
      <RadioMenu
        options={ORDERING_OPTIONS}
        value={ordering}
        onSelect={handleSort}
        align="end"
        className={styles.sort}
        aria-label={`Sort: ${ORDERING_LABELS[ordering]}`}
      >
        <ArrowUpDown size={16} aria-hidden="true" />
        {ORDERING_LABELS[ordering]}
        <ChevronDown size={14} aria-hidden="true" />
      </RadioMenu>
    </div>
  );
}
