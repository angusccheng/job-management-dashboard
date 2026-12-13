import { ArrowUpDown, ChevronDown, Plus } from "lucide-react";
import type { Ref } from "react";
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

interface JobsToolbarProps {
  params: JobListParams;
  /** New job opens the create row below the toolbar. */
  newJobRef: Ref<HTMLButtonElement>;
  isCreateOpen: boolean;
  createRowId: string;
  onNewJob: () => void;
}

/**
 * Status filter and sort order, then New job. Filter and sort live in the URL, so a view can be
 * reloaded and shared.
 */
export function JobsToolbar(props: JobsToolbarProps) {
  const { params, newJobRef, isCreateOpen, createRowId, onNewJob } = props;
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
      <div className={styles.actions}>
        <RadioMenu
          options={ORDERING_OPTIONS}
          value={ordering}
          onSelect={handleSort}
          align="end"
          className={styles.button}
          aria-label={`Sort: ${ORDERING_LABELS[ordering]}`}
        >
          <ArrowUpDown size={16} aria-hidden="true" />
          {ORDERING_LABELS[ordering]}
          <ChevronDown size={14} aria-hidden="true" />
        </RadioMenu>
        {/* Opens the row, or moves focus back into it. Never closes it, so never loses a draft. */}
        <button
          ref={newJobRef}
          type="button"
          className={styles.button}
          data-opens-create
          aria-expanded={isCreateOpen}
          aria-controls={createRowId}
          onClick={onNewJob}
        >
          <Plus size={16} aria-hidden="true" />
          New job
        </button>
      </div>
    </div>
  );
}
