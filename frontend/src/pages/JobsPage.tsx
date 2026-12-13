import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { CreateJobRow } from "../components/CreateJobRow.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { ErrorBanner } from "../components/ErrorBanner.tsx";
import { JobList } from "../components/JobList.tsx";
import { JobListSkeleton } from "../components/JobListSkeleton.tsx";
import { JobsToolbar } from "../components/JobsToolbar.tsx";
import { useJobs } from "../hooks/useJobs.ts";
import { useListFocus } from "../hooks/useListFocus.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { useAnnounceLoading } from "../hooks/useAnnounceLoading.ts";
import { listSearch, parseListParams } from "../utils/listParams.ts";
import { preloadJobDetailPage } from "./lazyPages.ts";
import styles from "./JobsPage.module.css";

export function JobsPage() {
  usePageTitle("Jobs");
  const [query] = useSearchParams();
  const params = parseListParams(query);
  const view = listSearch(params);
  const {
    data: jobs,
    error,
    isPending,
    isFetching,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useJobs(params);
  useAnnounceLoading("Loading jobs…", isPending);
  const { headingRef, handleFocus } = useListFocus(jobs);

  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  // The create row below the toolbar. New job and the empty list's button open it.
  const createRowId = useId();
  const newJobRef = useRef<HTMLButtonElement>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createFocusRequest, setCreateFocusRequest] = useState(0);
  const openCreate = useCallback(() => {
    setIsCreateOpen(true);
    setCreateFocusRequest((count) => count + 1);
  }, []);
  const closeCreate = useCallback(({ returnFocus }: { returnFocus: boolean }) => {
    setIsCreateOpen(false);
    if (returnFocus) newJobRef.current?.focus();
  }, []);

  // Once the list is on screen and the browser has nothing else to do, fetch the job page, so the
  // first click on a job doesn't wait for it. Safari has no idle callback: it waits a second.
  useEffect(() => {
    if (isPending) return;
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(preloadJobDetailPage);
      return () => cancelIdleCallback(id);
    }
    const timer = setTimeout(preloadJobDetailPage, 1000);
    return () => clearTimeout(timer);
  }, [isPending]);

  // Deleting every loaded row does not make the list empty while there are more pages.
  const isEmpty = jobs?.length === 0 && !hasNextPage;

  return (
    <div className={styles.page}>
      <section aria-labelledby="jobs-heading" onFocus={handleFocus}>
        <h2 id="jobs-heading" ref={headingRef} tabIndex={-1} className="visually-hidden">
          Jobs
        </h2>
        <JobsToolbar
          params={params}
          newJobRef={newJobRef}
          isCreateOpen={isCreateOpen}
          createRowId={createRowId}
          onNewJob={openCreate}
        />
        <CreateJobRow
          id={createRowId}
          isOpen={isCreateOpen}
          focusRequest={createFocusRequest}
          onClose={closeCreate}
        />
        {error && !isFetchNextPageError && (
          <ErrorBanner
            title="Couldn't load jobs"
            message={error.message}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        )}
        {isPending && <JobListSkeleton rows={8} />}
        {isEmpty && <EmptyState {...params} onCreate={openCreate} />}
        {jobs && !isEmpty && (
          <JobList
            key={view}
            view={view}
            jobs={jobs}
            hasNextPage={hasNextPage}
            isFetching={isFetching}
            loadMoreError={isFetchNextPageError ? (error?.message ?? null) : null}
            onLoadMore={loadMore}
          />
        )}
      </section>
    </div>
  );
}
