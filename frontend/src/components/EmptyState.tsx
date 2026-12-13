import { Inbox } from "lucide-react";
import { Notice } from "./Notice.tsx";

export function EmptyState() {
  return (
    <Notice icon={Inbox} title="No jobs yet">
      Enter a name above to create your first job.
    </Notice>
  );
}
