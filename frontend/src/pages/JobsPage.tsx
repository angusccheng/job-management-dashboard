import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { CreateJobForm } from "../components/CreateJobForm.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { ErrorBanner } from "../components/ErrorBanner.tsx";
import { JobList } from "../components/JobList.tsx";
import { JobListSkeleton } from "../components/JobListSkeleton.tsx";
import { JobsToolbar } from "../components/JobsToolbar.tsx";
import { useJobs } from "../hooks/useJobs.ts";
import { useListFocus } from "../hooks/useListFocus.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { useAnnounceLoading } from "../hooks/useToast.ts";
import { listSearch, parseListParams } from "../utils/listParams.ts";
import styles from "./JobsPage.module.css";

export function JobsPage() {
  usePageTitle("Jobs");
  const [query] = useSearchParams();
  const params = parseListParams(query);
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

  // Deleting every loaded row does not make the list empty while there are more pages.
  const isEmpty = jobs?.length === 0 && !hasNextPage;

  return (
    <div className={styles.page}>
      <CreateJobForm />
      <section aria-labelledby="jobs-heading" onFocus={handleFocus}>
        <h2 id="jobs-heading" ref={headingRef} tabIndex={-1} className="visually-hidden">
          Jobs
        </h2>
        <JobsToolbar params={params} />
        {error && !isFetchNextPageError && (
          <ErrorBanner
            title="Couldn't load jobs"
            message={error.message}
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <JobListSkeleton rows={8} />}
        {isEmpty && <EmptyState {...params} />}
        {jobs && !isEmpty && (
          <JobList
            // A different view is a different list: don't carry over scroll or confirm state.
            key={listSearch(params)}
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
