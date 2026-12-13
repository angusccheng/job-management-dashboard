import { SearchX } from "lucide-react";
import { ButtonLink } from "../components/Button.tsx";
import { Notice } from "../components/Notice.tsx";
import { usePageTitle } from "../hooks/usePageTitle.ts";

/** For URLs that match no route. */
export function NotFoundPage() {
  usePageTitle("Page not found");
  return (
    <Notice
      icon={SearchX}
      title="Page not found"
      titleAs="h1"
      action={<ButtonLink to="/">Go to jobs</ButtonLink>}
    >
      There's nothing at this address. Check the link for typos.
    </Notice>
  );
}
