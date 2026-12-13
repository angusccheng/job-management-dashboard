import { Inbox } from "lucide-react";
import { useHeaderActions } from "../hooks/useHeaderActions.ts";
import { type JobListParams, STATUS_LABELS } from "../types/job.ts";
import { listSearch } from "../utils/listParams.ts";
import { Button, ButtonLink } from "./Button.tsx";
import { Notice } from "./Notice.tsx";

/** For a view without jobs. */
export function EmptyState({ status, ordering }: JobListParams) {
  const { openCreate } = useHeaderActions();
  if (!status) {
    return (
      <Notice
        icon={Inbox}
        title="No jobs yet"
        action={
          <Button data-opens-create onClick={openCreate}>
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
