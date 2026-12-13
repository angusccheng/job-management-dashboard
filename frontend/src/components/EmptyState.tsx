import { Inbox } from "lucide-react";
import { type JobListParams, STATUS_LABELS } from "../types/job.ts";
import { listSearch } from "../utils/listParams.ts";
import { ButtonLink } from "./Button.tsx";
import { Notice } from "./Notice.tsx";

/** For a view without jobs. */
export function EmptyState({ status, ordering }: JobListParams) {
  if (!status) {
    return (
      <Notice icon={Inbox} title="No jobs yet">
        Enter a name above to create your first job.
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
