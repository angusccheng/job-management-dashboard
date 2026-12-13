import { Inbox } from "lucide-react";
import { type JobListParams, STATUS_LABELS } from "../types/job.ts";
import { listSearch } from "../utils/listParams.ts";
import { Button, ButtonLink } from "./Button.tsx";
import { Notice } from "./Notice.tsx";

interface EmptyStateProps extends JobListParams {
  /** Opens the create row. */
  onCreate: () => void;
}

/** For a view without jobs. */
export function EmptyState({ status, ordering, onCreate }: EmptyStateProps) {
  if (!status) {
    return (
      <Notice
        icon={Inbox}
        title="No jobs yet"
        action={
          <Button data-opens-create onClick={onCreate}>
            Create your first job
          </Button>
        }
      >
        Jobs you create will appear here.
      </Notice>
    );
  }
  return (
    <Notice
      icon={Inbox}
      title={`No ${STATUS_LABELS[status].toLowerCase()} jobs`}
      action={
        <ButtonLink to={{ pathname: "/", search: listSearch({ ordering }) }}>
          Show all jobs
        </ButtonLink>
      }
    >
      Jobs with this status will appear here.
    </Notice>
  );
}
