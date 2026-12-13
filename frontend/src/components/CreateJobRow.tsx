import { LoaderCircle } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../api/client.ts";
import { useCreateJob } from "../hooks/useCreateJob.ts";
import { JOB_NAME_MAX_LENGTH } from "../types/job.ts";
import { Button } from "./Button.tsx";
import styles from "./CreateJobRow.module.css";

/**
 * Put on each button that opens the row. A click on one doesn't count as a click elsewhere, so an
 * open, empty row doesn't close again straight after the button opened it.
 */
const OPENS_CREATE_SELECTOR = "[data-opens-create]";

/** Same rules as the API. Expects a trimmed name. */
function validateName(name: string): string | null {
  if (name === "") {
    return "Enter a job name.";
  }
  // Count characters the way Python does: an emoji is one, not two UTF-16 units.
  if (Array.from(name).length > JOB_NAME_MAX_LENGTH) {
    return `Use ${JOB_NAME_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

interface CreateJobRowProps {
  /** For the opener's aria-controls. */
  id: string;
  isOpen: boolean;
  /** Goes up by one each time the row is asked to open, so it takes focus again if open. */
  focusRequest: number;
  /** Escape asks to give focus back to the opener; a click elsewhere leaves it where it went. */
  onClose: (options: { returnFocus: boolean }) => void;
}

/**
 * The list's create row: a job name field and a Create button. It slides open below the toolbar,
 * stays open for the next name, and closes with Escape or a click elsewhere, but only when it is
 * empty, so a half-typed name is never lost.
 */
export function CreateJobRow({ id, isOpen, focusRequest, onClose }: CreateJobRowProps) {
  const [name, setName] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const createJob = useCreateJob();

  // "Enter a job name." from before would be confusing when the row opens again. A server error
  // stays: it is about the name that is still in the field.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (!isOpen) setValidationError(null);
  }

  const serverNameError =
    createJob.error instanceof ApiError ? createJob.error.fieldErrors["name"]?.[0] : undefined;
  const nameError = validationError ?? serverNameError;
  const formError =
    createJob.error && !serverNameError
      ? `Couldn't create the job. ${createJob.error.message}`
      : undefined;
  const error = isOpen ? (nameError ?? formError) : undefined;

  useEffect(() => {
    // The row is still sliding open: scrolling now would aim at where the field is not yet.
    if (isOpen) inputRef.current?.focus({ preventScroll: true });
  }, [isOpen, focusRequest]);

  // A click elsewhere closes an empty row. On click, not pointer down: closing moves everything
  // below the row up, and the click would land on something else. Losing focus doesn't close it:
  // switching to another window and back should find it as it was.
  useEffect(() => {
    if (!isOpen || name !== "") return;
    function handleClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (rowRef.current?.contains(target) || target.closest(OPENS_CREATE_SELECTOR)) return;
      onClose({ returnFocus: false });
    }
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [isOpen, name, onClose]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (createJob.isPending) return;

    const trimmedName = name.trim();
    const invalid = validateName(trimmedName);
    setValidationError(invalid);
    inputRef.current?.focus();
    if (invalid) {
      createJob.reset();
      return;
    }
    createJob.mutate(trimmedName, { onSuccess: () => setName("") });
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && name === "") onClose({ returnFocus: true });
  }

  function handleChange(value: string) {
    setName(value);
    setValidationError(null);
    if (createJob.isError) createJob.reset();
  }

  return (
    // inert while closed: out of the tab order and hidden from screen readers at once, while it
    // is still sliding shut.
    <div
      ref={rowRef}
      id={id}
      className={styles.row}
      data-open={isOpen || undefined}
      inert={!isOpen}
    >
      <div className={styles.clip}>
        {/* noValidate: the browser's own messages would replace the inline error below. */}
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.fields}>
            <label htmlFor={inputId} className="visually-hidden">
              Job name
            </label>
            <input
              ref={inputRef}
              id={inputId}
              className={styles.input}
              type="text"
              placeholder="Job name"
              autoComplete="off"
              enterKeyHint="go"
              aria-required="true"
              aria-invalid={nameError !== undefined}
              aria-describedby={error ? errorId : undefined}
              readOnly={createJob.isPending}
              value={name}
              onChange={(event) => handleChange(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <Button
              type="submit"
              aria-disabled={createJob.isPending}
              aria-busy={createJob.isPending}
            >
              {createJob.isPending && (
                <LoaderCircle className={styles.spinner} size={16} aria-hidden="true" />
              )}
              Create
            </Button>
          </div>
          {error && (
            <p id={errorId} className={styles.error} role="alert">
              {error}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
