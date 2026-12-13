import { type ReactNode, useState } from "react";
import { LoadingAnnouncerContext } from "../hooks/useAnnounceLoading.ts";

/**
 * A live region that is always in the page, so that screen readers notice when its text changes.
 * Only for "Loading…" messages: toasts have their own, in Sonner's list.
 */
export function LoadingAnnouncer({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <LoadingAnnouncerContext value={setMessage}>
      {children}
      <div className="visually-hidden" role="status">
        {message}
      </div>
    </LoadingAnnouncerContext>
  );
}
