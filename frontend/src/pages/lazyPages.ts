/**
 * Pages that are downloaded the first time they are needed, so the list's own download stays
 * small. The list is where almost every visit starts.
 */
export const loadJobDetailPage = () => import("./JobDetailPage.tsx");
export const loadNotFoundPage = () => import("./NotFoundPage.tsx");

/**
 * Fetches the job page ahead of the first click on a job. A failure is ignored here: the click
 * tries again, and shows the error page if that fails too.
 */
export function preloadJobDetailPage(): void {
  loadJobDetailPage().catch(() => {});
}
