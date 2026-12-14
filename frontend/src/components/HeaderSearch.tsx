import { Command } from "cmdk";
import { Search } from "lucide-react";
import {
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { SEARCH_LIMIT, SEARCH_MIN_LENGTH, useJobSearch } from "../hooks/useJobSearch.ts";
import { jobLinkState } from "../utils/listLink.ts";
import { Button } from "./Button.tsx";
import styles from "./HeaderSearch.module.css";
import { Spinner } from "./Spinner.tsx";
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
 * The header's search bar. It finds jobs by name, newest first, and Enter or a click opens one. Text
 * that looks like an ID ("59", "#59", "ID 59") also finds the job with that ID, listed first.
 * Its results open on a click in the bar, on typing, and on ⌘K (Ctrl K) or "/" from anywhere,
 * except while a dialog or a menu is open.
 */
export function HeaderSearch() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  // The highlighted result, by job id. Many jobs can share a name.
  const [selected, setSelected] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const search = useJobSearch(input, isOpen);
  const { results, idMatch } = search;
  // The ID match first, then the name matches. The API never lists a job in both.
  const matches = results && (idMatch ? [idMatch, ...results] : results);

  // New results start with the first one highlighted, so Enter opens the top match.
  const resultIds = matches?.map((job) => job.id).join(",");
  const [shownResultIds, setShownResultIds] = useState(resultIds);
  if (shownResultIds !== resultIds) {
    setShownResultIds(resultIds);
    setSelected(matches?.[0] ? String(matches[0].id) : "");
  }

  // cmdk always marks its field as expanded, and its own value comes after ours, so the attribute
  // is set here instead. React leaves it alone afterwards: the value cmdk passes never changes.
  useLayoutEffect(() => {
    inputRef.current?.setAttribute("aria-expanded", String(isOpen));
  }, [isOpen]);

  // Closing leaves an empty bar, ready for the next search.
  const close = useCallback(() => {
    setIsOpen(false);
    setInput("");
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
      const isSlash = event.key === "/" && !hasModifier && !isTyping(event.target);
      if (!isSlash && !isSearchShortcut(event)) return;
      // A dialog or a menu has the keyboard: its keys are its own.
      if (document.querySelector('[role="alertdialog"], [role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      setIsOpen(true);
      inputRef.current?.focus();
      // Typing then replaces the term, if there is one.
      inputRef.current?.select();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // A click anywhere else closes it. So does moving focus out with the keyboard, but not leaving
  // the window: coming back should find the search as it was.
  useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !wrapperRef.current?.contains(event.target)) close();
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

  function handleChange(value: string) {
    setInput(value);
    setIsOpen(true);
  }

  function handleKeyDown(event: ReactKeyboardEvent) {
    // While the results are for an earlier term, Enter could open a job the user hasn't seen.
    if (event.key === "Enter" && !search.isCurrent) event.preventDefault();
  }

  function handleInputKeyDown(event: ReactKeyboardEvent) {
    // Clears the term, then closes the results. Focus stays in the bar, where typing reopens them.
    if (event.key === "Escape" && isOpen) {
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

  const status = searchStatus(search);
  return (
    <div
      ref={wrapperRef}
      className={styles.search}
      data-open={isOpen || undefined}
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
            placeholder="Search jobs…"
            enterKeyHint="go"
            aria-keyshortcuts={IS_MAC ? "Meta+K /" : "Control+K /"}
            value={input}
            onValueChange={handleChange}
            onClick={() => setIsOpen(true)}
            onKeyDown={handleInputKeyDown}
          />
          {search.isFetching ? (
            <Spinner className={styles.fetching} />
          ) : (
            input === "" && (
              <kbd className={styles.shortcut} aria-hidden="true">
                {SHORTCUT_LABEL}
              </kbd>
            )
          )}
        </div>
        {isOpen && (
          // Clicks in here must not take focus from the field, or the search would close.
          <div className={styles.panel} onMouseDown={(event) => event.preventDefault()}>
            <p className={status.isVisible ? styles.message : "visually-hidden"} aria-live="polite">
              {status.text}
            </p>
            {search.error && search.isSearchable && (
              // Enter here belongs to the button. The search's own Enter handling (ours and
              // cmdk's) is for the results, and would cancel the click.
              <div className={styles.retry} onKeyDown={(event) => event.stopPropagation()}>
                <Button onClick={search.retry}>Retry</Button>
              </div>
            )}
            <Command.List
              className={styles.list}
              label="Search results"
              data-stale={(results && !search.isCurrent) || undefined}
            >
              {matches?.map((job) => (
                <Command.Item
                  key={job.id}
                  value={String(job.id)}
                  className={styles.item}
                  onSelect={() => openJob(job.id)}
                >
                  <StatusIcon status={job.current_status} />
                  <span className={styles.name}>
                    {job.id === idMatch?.id && <span className={styles.idLabel}>ID {job.id}</span>}
                    {job.name}
                  </span>
                  <StatusBadge status={job.current_status} />
                </Command.Item>
              ))}
            </Command.List>
            {results && search.hasMore && (
              <p className={styles.more}>
                Showing the {SEARCH_LIMIT} newest name matches. Keep typing to narrow them down.
              </p>
            )}
          </div>
        )}
      </Command>
    </div>
  );
}

/** What the panel says above the results. With results, it only tells screen readers the count. */
function searchStatus(search: ReturnType<typeof useJobSearch>): {
  text: string;
  isVisible: boolean;
} {
  if (!search.isSearchable) {
    // One line: a taller panel would cover the toolbar's buttons.
    const text = `Type at least ${SEARCH_MIN_LENGTH} characters, or a job's ID.`;
    return { text, isVisible: true };
  }
  if (search.error) {
    return { text: `Couldn't search. ${search.error.message}`, isVisible: true };
  }
  if (!search.results) {
    return { text: "Searching…", isVisible: true };
  }
  if (search.results.length === 0 && !search.idMatch) {
    return search.isCurrent
      ? { text: `No jobs match “${search.term}”.`, isVisible: true }
      : { text: "Searching…", isVisible: true };
  }
  const count = search.results.length;
  const byName = search.hasMore
    ? `More than ${count} jobs found. Showing the ${count} newest.`
    : `${count} ${count === 1 ? "job" : "jobs"} found.`;
  if (!search.idMatch) return { text: byName, isVisible: false };
  const byId = `Job ID ${search.idMatch.id} found.`;
  return { text: count === 0 ? byId : `${byId} By name: ${byName}`, isVisible: false };
}
