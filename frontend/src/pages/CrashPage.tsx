import { TriangleAlert } from "lucide-react";
import { Button } from "../components/Button.tsx";
import { Notice } from "../components/Notice.tsx";
import { usePageTitle } from "../hooks/usePageTitle.ts";

/** Shown when a page throws while rendering, in place of the router's developer message. */
export function CrashPage() {
  usePageTitle("Something went wrong");
  return (
    <Notice
      icon={TriangleAlert}
      title="Something went wrong"
      titleAs="h1"
      action={<Button onClick={() => window.location.reload()}>Reload</Button>}
    >
      This page stopped working. Your jobs are safe on the server.
    </Notice>
  );
}
