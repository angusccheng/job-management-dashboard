import { Command } from "cmdk";
import { LoaderCircle, Search } from "lucide-react";
import {
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { HEADER_ACTION_ATTRIBUTE, useHeaderActions } from "../hooks/useHeaderActions.ts";
import { SEARCH_LIMIT, SEARCH_MIN_LENGTH, useJobSearch } from "../hooks/useJobSearch.ts";
import { jobLinkState } from "../utils/listLink.ts";
import { Button } from "./Button.tsx";
import styles from "./HeaderSearch.module.css";
import { IconButton } from "./IconButton.tsx";
import { StatusBadge } from "./StatusBadge.tsx";
import { StatusIcon } from "./StatusIcon.tsx";

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);
const SHORTCUT_LABEL = IS_MAC ? "⌘K" : "Ctrl K";

/** ⌘K on a Mac, Ctrl K elsewhere. Each is something else on the other system. */
function isSearchShortcut(event: KeyboardEvent): boolean {
  const modifier = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  return modifier && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k";
}

/** "/" types a slash in a field, so it only opens search when the user isn't typing. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches("input, textarea, select"))
  );
}

/**
 * The header's search. Its button opens a field that finds jobs by name, newest first, and Enter
 * or a click opens one. ⌘K (Ctrl K) and "/" open it from anywhere, except while a dialog or a
 * menu is open.
 */
export function HeaderSearch() {
  const { openAction, setOpenAction } = useHeaderActions();
  const isOpen = openAction === "search";
  const [input, setInput] = useState("");
  // The highlighted result, by job id. Many jobs can share a name.
  const [selected, setSelected] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(isOpen);
  const navigate = useNavigate();
  const location = useLocation();
  const search = useJobSearch(input, isOpen);
  const { results } = search;

  // New results start with the first one highlighted, so Enter opens the top match.
  const resultIds = results?.map((job) => job.id).join(",");
  const [shownResultIds, setShownResultIds] = useState(resultIds);
  if (shownResultIds !== resultIds) {
    setShownResultIds(resultIds);
    setSelected(results?.[0] ? String(results[0].id) : "");
  }

  const open = useCallback(() => {
    if (isOpen) {
      inputRef.current?.select();
      inputRef.current?.focus();
      return;
    }
    // Closing leaves the old term behind; a new search starts empty.
    setInput("");
    setOpenAction("search");
  }, [isOpen, setOpenAction]);

  const close = useCallback(() => setOpenAction(null), [setOpenAction]);

  // Focus moves into the field when it opens. When it closes, the field is gone: if focus was in
  // it, it goes back to the button. A new page moves it on from there (see AppLayout).
  useEffect(() => {
    const opened = isOpen && !wasOpen.current;
    const closed = !isOpen && wasOpen.current;
    wasOpen.current = isOpen;
    if (opened) inputRef.current?.focus();
    if (closed && document.activeElement === document.body) buttonRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
      const isSlash = event.key === "/" && !hasModifier && !isTyping(event.target);
      if (!isSlash && !isSearchShortcut(event)) return;
      // A dialog or a menu has the keyboard: its keys are its own.
      if (document.querySelector('[role="alertdialog"], [role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      open();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  // A click anywhere else closes it. So does moving focus out with the keyboard, but not leaving
  // the window: coming back should find the search as it was.
  useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(`[${HEADER_ACTION_ATTRIBUTE}]`)) return;
      close();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, close]);

  function handleBlur(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next instanceof Node && !wrapperRef.current?.contains(next)) close();
  }

  function openJob(id: number) {
    close();
    void navigate(`/jobs/${id}`, { state: jobLinkState(location) });
  }

  function handleKeyDown(event: ReactKeyboardEvent) {
    // While the results are for an earlier term, Enter could open a job the user hasn't seen.
    if (event.key === "Enter" && !search.isCurrent) event.preventDefault();
  }

  function handleInputKeyDown(event: ReactKeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (input !== "") {
        setInput("");
      } else {
        close();
      }
    }
    // The list would take these to jump to its first or last result; in a field, they move the
    // cursor.
    if (event.key === "Home" || event.key === "End") event.stopPropagation();
  }

  if (!isOpen) {
    return (
      <div className={styles.search} data-header-action>
        <IconButton
          ref={buttonRef}
          icon={Search}
          label="Search jobs"
          tooltip={`Search ${SHORTCUT_LABEL}`}
          tooltipSide="bottom"
          aria-expanded={false}
          aria-keyshortcuts={IS_MAC ? "Meta+K /" : "Control+K /"}
          onClick={open}
        />
      </div>
    );
  }

  const status = searchStatus(search);
  return (
    <div
      ref={wrapperRef}
      className={styles.search}
      data-header-action
      data-open
      onBlur={handleBlur}
    >
      <Command
        className={styles.command}
        label="Search jobs"
        shouldFilter={false}
        vimBindings={false}
        value={selected}
        onValueChange={setSelected}
        onKeyDown={handleKeyDown}
      >
        <div className={styles.field}>
          <Search className={styles.fieldIcon} size={16} aria-hidden="true" />
          <Command.Input
            ref={inputRef}
            className={styles.input}
            placeholder="Search jobs"
            enterKeyHint="go"
            value={input}
            onValueChange={setInput}
            onKeyDown={handleInputKeyDown}
          />
          {search.isFetching && (
            <LoaderCircle className={styles.spinner} size={16} aria-hidden="true" />
          )}
        </div>
        {/* Clicks in here must not take focus from the field, or the search would close. */}
        <div className={styles.panel} onMouseDown={(event) => event.preventDefault()}>
          <p className={status.isVisible ? styles.message : "visually-hidden"} aria-live="polite">
            {status.text}
          </p>
          {search.error && search.isLongEnough && (
            <div className={styles.retry}>
              <Button onClick={search.retry}>Retry</Button>
            </div>
          )}
          <Command.List
            className={styles.list}
            label="Search results"
            data-stale={(results && !search.isCurrent) || undefined}
          >
            {results?.map((job) => (
              <Command.Item
                key={job.id}
                value={String(job.id)}
                className={styles.item}
                onSelect={() => openJob(job.id)}
              >
                <StatusIcon status={job.current_status} />
                <span className={styles.name}>{job.name}</span>
                <StatusBadge status={job.current_status} />
              </Command.Item>
            ))}
          </Command.List>
          {results && search.hasMore && (
            <p className={styles.more}>
              Showing the {SEARCH_LIMIT} newest matches. Keep typing to narrow them down.
            </p>
          )}
        </div>
      </Command>
    </div>
  );
}

/** What the panel says above the results. With results, it only tells screen readers the count. */
function searchStatus(search: ReturnType<typeof useJobSearch>): {
  text: string;
  isVisible: boolean;
} {
  if (!search.isLongEnough) {
    const text = `Type at least ${SEARCH_MIN_LENGTH} characters to search job names.`;
    return { text, isVisible: true };
  }
  if (search.error) {
    return { text: `Couldn't search. ${search.error.message}`, isVisible: true };
  }
  if (!search.results) {
    return { text: "Searching…", isVisible: true };
  }
  if (search.results.length === 0) {
    return search.isCurrent
      ? { text: `No jobs match “${search.term}”.`, isVisible: true }
      : { text: "Searching…", isVisible: true };
  }
  const count = search.results.length;
  return {
    text: search.hasMore
      ? `More than ${count} jobs found. Showing the ${count} newest.`
      : `${count} ${count === 1 ? "job" : "jobs"} found.`,
    isVisible: false,
  };
}
