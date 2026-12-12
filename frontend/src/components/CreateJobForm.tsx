import { Plus } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import { ApiError } from "../api/client.ts";
import { useCreateJob } from "../hooks/useCreateJob.ts";
import { type Job, JOB_NAME_MAX_LENGTH } from "../types/job.ts";
import styles from "./CreateJobForm.module.css";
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

export function CreateJobForm({ onCreated }: { onCreated: (job: Job) => void }) {
  const [name, setName] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const createJob = useCreateJob();

  const serverNameError =
    createJob.error instanceof ApiError ? createJob.error.fieldErrors["name"]?.[0] : undefined;
  const nameError = validationError ?? serverNameError;
  const formError =
    createJob.error && !serverNameError
      ? `Couldn't create the job. ${createJob.error.message}`
      : undefined;
  const error = nameError ?? formError;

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
    createJob.mutate(trimmedName, {
      onSuccess: (job) => {
        setName("");
        onCreated(job);
      },
    });
  }

  function handleChange(value: string) {
    setName(value);
    setValidationError(null);
    if (createJob.isError) createJob.reset();
  }

  return (
    // noValidate: the browser's own messages would replace the inline error below.
    <form onSubmit={handleSubmit} noValidate>
      <div className={styles.form}>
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
          aria-required="true"
          aria-invalid={nameError !== undefined}
          aria-describedby={error ? errorId : undefined}
          readOnly={createJob.isPending}
          value={name}
          onChange={(event) => handleChange(event.target.value)}
        />
        <IconButton
          type="submit"
          icon={Plus}
          label="Create job"
          tooltip="Create job"
          variant="primary"
          isLoading={createJob.isPending}
          disabled={createJob.isPending}
        />
      </div>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
