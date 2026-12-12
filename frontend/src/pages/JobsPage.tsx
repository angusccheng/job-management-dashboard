import { Cpu } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { CreateJobForm } from "../components/CreateJobForm.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { ErrorBanner } from "../components/ErrorBanner.tsx";
import { JobList } from "../components/JobList.tsx";
import { JobListSkeleton } from "../components/JobListSkeleton.tsx";
import { useJobs } from "../hooks/useJobs.ts";
import type { Job } from "../types/job.ts";
import styles from "./JobsPage.module.css";

export function JobsPage() {
  const {
    data: jobs,
    error,
    isPending,
    isFetching,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useJobs();
  const [announcement, setAnnouncement] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  const handleDeleted = useCallback((job: Job) => {
    setAnnouncement(`Deleted ${job.name}`);
    // If focus was in the deleted row it would be lost. Leave it alone if the user moved on.
    const focusedRow = document.activeElement?.closest("[data-job-id]");
    if (focusedRow?.getAttribute("data-job-id") === String(job.id)) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // Deleting every loaded row does not make the list empty while there are more pages.
  const isEmpty = jobs?.length === 0 && !hasNextPage;

  return (
    <>
      <header className={styles.header}>
        <div className={styles.container}>
          <h1 className={styles.title}>
            <Cpu className={styles.titleIcon} size={20} aria-hidden="true" />
            Job Management Dashboard
          </h1>
        </div>
      </header>
      <main className={styles.main}>
        <CreateJobForm onCreated={(job) => setAnnouncement(`Created ${job.name}`)} />
        <section aria-labelledby="jobs-heading">
          <h2 id="jobs-heading" ref={headingRef} tabIndex={-1} className="visually-hidden">
            Jobs
          </h2>
          {error && !isFetchNextPageError && (
            <ErrorBanner
              title="Couldn't load jobs"
              message={error.message}
              onRetry={() => void refetch()}
            />
          )}
          {isPending && <JobListSkeleton rows={8} />}
          {isEmpty && <EmptyState />}
          {jobs && !isEmpty && (
            <JobList
              jobs={jobs}
              hasNextPage={hasNextPage}
              isFetching={isFetching}
              loadMoreError={isFetchNextPageError ? (error?.message ?? null) : null}
              onLoadMore={loadMore}
              onDeleted={handleDeleted}
            />
          )}
        </section>
      </main>
      {/* The page's only polite live region. Errors use role="alert" where they appear. */}
      <p className="visually-hidden" role="status">
        {isPending ? "Loading jobs…" : announcement}
      </p>
    </>
  );
}
