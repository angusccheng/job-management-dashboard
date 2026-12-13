import { useWindowVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import { useCallback, useEffect, useState } from "react";
import { useNow } from "../hooks/useNow.ts";
import type { Job } from "../types/job.ts";
import { ErrorBanner } from "./ErrorBanner.tsx";
import styles from "./JobList.module.css";
import { JobListSkeleton } from "./JobListSkeleton.tsx";
import { JobRow } from "./JobRow.tsx";

/** First guess only: every rendered row is measured. */
const ESTIMATED_ROW_HEIGHT = 64;
/** Start loading the next page when this few loaded rows are left below the rendered ones. */
const LOAD_MORE_THRESHOLD = 10;

/**
 * The row heights each view had when it was last left. The estimate is too low on phones, so
 * without these the saved scroll position would lead to different jobs when going back to a view.
 */
const savedRowHeights = new Map<string, VirtualItem[]>();

interface JobListProps {
  /** Identifies the filter and ordering. Use it as the key too: another view is another list. */
  view: string;
  jobs: Job[];
  hasNextPage: boolean;
  isFetching: boolean;
  /** Why the last attempt to load another page failed, if it did. */
  loadMoreError: string | null;
  onLoadMore: () => void;
}

/** Virtualized, infinitely scrolling list. Only the rows near the viewport are in the DOM. */
export function JobList(props: JobListProps) {
  const { view, jobs, hasNextPage, isFetching, loadMoreError, onLoadMore } = props;
  const now = useNow();

  // Distance from the top of the page to the list. It goes slightly stale when something above
  // the list changes height (the create row, an error); overscan more than covers that.
  const [scrollMargin, setScrollMargin] = useState(0);
  const measureList = useCallback((list: HTMLUListElement | null) => {
    if (list) setScrollMargin(list.getBoundingClientRect().top + window.scrollY);
  }, []);

  const [initialRowHeights] = useState(() => savedRowHeights.get(view) ?? []);
  const virtualizer = useWindowVirtualizer({
    count: jobs.length,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    getItemKey: useCallback((index: number) => jobs[index]?.id ?? index, [jobs]),
    overscan: 8,
    scrollMargin,
    initialMeasurementsCache: initialRowHeights,
  });
  useEffect(
    () => () => void savedRowHeights.set(view, virtualizer.takeSnapshot()),
    [view, virtualizer],
  );

  const virtualRows = virtualizer.getVirtualItems();
  const lastRenderedIndex = virtualRows.at(-1)?.index ?? -1;

  const shouldLoadMore =
    hasNextPage &&
    !isFetching &&
    loadMoreError === null &&
    lastRenderedIndex >= jobs.length - LOAD_MORE_THRESHOLD;
  useEffect(() => {
    if (shouldLoadMore) onLoadMore();
  }, [shouldLoadMore, onLoadMore]);

  return (
    <>
      <ul
        ref={measureList}
        className={styles.list}
        // Safari drops list semantics from lists styled with list-style: none.
        role="list"
        aria-label="Jobs"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualRows.map((virtualRow) => {
          const job = jobs[virtualRow.index];
          if (!job) return null;
          return (
            <li
              key={virtualRow.key}
              ref={virtualizer.measureElement}
              className={styles.item}
              style={{ transform: `translateY(${virtualRow.start - scrollMargin}px)` }}
              data-index={virtualRow.index}
              data-testid="job-row"
              data-job-id={job.id}
              // Most rows are not in the DOM, so state each row's position explicitly.
              // -1 means "total unknown": there are more pages to load.
              aria-posinset={virtualRow.index + 1}
              aria-setsize={hasNextPage ? -1 : jobs.length}
            >
              <JobRow job={job} now={now} />
            </li>
          );
        })}
      </ul>
      {hasNextPage && (
        <div className={styles.footer}>
          {loadMoreError === null ? (
            <JobListSkeleton rows={2} />
          ) : (
            <ErrorBanner
              title="Couldn't load more jobs"
              message={loadMoreError}
              onRetry={onLoadMore}
              isRetrying={isFetching}
            />
          )}
        </div>
      )}
    </>
  );
}
