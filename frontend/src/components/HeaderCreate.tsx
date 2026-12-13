import { Plus } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ApiError } from "../api/client.ts";
import { useCreateJob } from "../hooks/useCreateJob.ts";
import {
  HEADER_ACTION_ATTRIBUTE,
  OPENS_CREATE_ATTRIBUTE,
  useHeaderActions,
} from "../hooks/useHeaderActions.ts";
import { JOB_NAME_MAX_LENGTH } from "../types/job.ts";
import styles from "./HeaderCreate.module.css";
import { IconButton } from "./IconButton.tsx";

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

/**
 * The header's + button. The first click opens a field for the job's name; Enter or another click
 * on + creates the job. The field stays open for the next name, and closes with Escape or a click
 * elsewhere, but only when it is empty, so a half-typed name is never lost.
 */
export function HeaderCreate() {
  const { openAction, setOpenAction, createFocusRequest } = useHeaderActions();
  const isOpen = openAction === "create";
  // Kept while closed: opening Search closes Create, and the name is still there afterwards.
  const [name, setName] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const errorId = useId();
  const createJob = useCreateJob();

  // "Enter a job name." from before would be confusing when Create opens again. A server error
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
    if (isOpen) inputRef.current?.focus();
  }, [isOpen, createFocusRequest]);

  // A click elsewhere closes an empty Create. Losing focus doesn't: switching to another window
  // and back should find it as it was.
  useEffect(() => {
    if (!isOpen || name !== "") return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (wrapperRef.current?.contains(target)) return;
      if (target.closest(`[${OPENS_CREATE_ATTRIBUTE}], [${HEADER_ACTION_ATTRIBUTE}]`)) return;
      setOpenAction(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, name, setOpenAction]);

  function submit() {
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

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  // Never a submit button: the click that opens Create would also submit it, empty.
  function handleButtonClick(event: MouseEvent) {
    // The second click of a double-click on a closed +. Its mousedown took focus from the field.
    if (event.detail > 1) {
      inputRef.current?.focus();
      return;
    }
    if (isOpen) {
      submit();
    } else {
      setOpenAction("create");
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && name === "") {
      setOpenAction(null);
      buttonRef.current?.focus();
    }
  }

  function handleChange(value: string) {
    setName(value);
    setValidationError(null);
    if (createJob.isError) createJob.reset();
  }

  return (
    // noValidate: the browser's own messages would replace the inline error below.
    <form
      ref={wrapperRef}
      className={styles.create}
      data-header-action
      data-open={isOpen || undefined}
      onSubmit={handleSubmit}
      noValidate
    >
      <div className={styles.field} hidden={!isOpen}>
        <label htmlFor={inputId} className="visually-hidden">
          Job name
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className={styles.input}
          type="text"
          placeholder="New job name"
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
        {error && (
          <p id={errorId} className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
      <IconButton
        ref={buttonRef}
        icon={Plus}
        label="Create job"
        tooltip="Create job"
        tooltipSide="bottom"
        variant="primary"
        aria-expanded={isOpen}
        aria-controls={inputId}
        isLoading={createJob.isPending}
        aria-disabled={createJob.isPending}
        onClick={handleButtonClick}
      />
    </form>
  );
}
