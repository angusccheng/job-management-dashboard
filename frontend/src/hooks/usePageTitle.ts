import { useEffect } from "react";

export const APP_NAME = "Job Management Dashboard";

/**
 * Sets the tab's title to "{title} · Job Management Dashboard".
 *
 * Not React's own <title>: that adds a second one, and browsers use the first, from index.html.
 */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;
  }, [title]);
}
