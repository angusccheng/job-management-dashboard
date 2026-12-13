import { ArrowLeft, SearchX, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { ApiError } from "../api/client.ts";
import { ButtonLink } from "../components/Button.tsx";
import { DeleteConfirm } from "../components/DeleteConfirm.tsx";
import { ErrorBanner } from "../components/ErrorBanner.tsx";
import { IconButton } from "../components/IconButton.tsx";
import { JobListSkeleton } from "../components/JobListSkeleton.tsx";
import { Notice } from "../components/Notice.tsx";
import { StatusHistory } from "../components/StatusHistory.tsx";
import { StatusMenu } from "../components/StatusMenu.tsx";
import { DateTime, RelativeTime } from "../components/Time.tsx";
import { useConfirmStep } from "../hooks/useConfirmStep.ts";
import { useDeleteJob } from "../hooks/useDeleteJob.ts";
import { useJob } from "../hooks/useJob.ts";
import { useNow } from "../hooks/useNow.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { useRowMutation } from "../hooks/useRowMutation.ts";
import { useAnnounceLoading } from "../hooks/useAnnounceLoading.ts";
import { useUpdateJobStatus } from "../hooks/useUpdateJobStatus.ts";
import type { Job } from "../types/job.ts";
import { backToList } from "../utils/listLink.ts";
import styles from "./JobDetailPage.module.css";

export function JobDetailPage() {
  const { id = "" } = useParams();
  // Anything else can't be a job, so there is no need to ask the server.
  if (!/^\d+$/.test(id)) return <JobNotFound />;
  // The key gives each job its own confirm step and mutations.
  return <JobLoader key={id} id={Number(id)} />;
}

function JobLoader({ id }: { id: number }) {
  const { data: job, error, isPending, refetch } = useJob(id);
  useAnnounceLoading("Loading job…", isPending);

  // Checked first: the job may be known from the list, but deleted since.
  if (error instanceof ApiError && error.status === 404) return <JobNotFound />;

  return (
    <div className={styles.page}>
      <BackLink />
      {error && (
        <ErrorBanner
          title="Couldn't load this job"
          message={error.message}
          onRetry={() => void refetch()}
        />
      )}
      {isPending && <JobListSkeleton rows={3} />}
      {job && <JobDetail job={job} />}
    </div>
  );
}

function JobDetail({ job }: { job: Job }) {
  usePageTitle(job.name);
  const now = useNow();
  const navigate = useNavigate();
  const location = useLocation();
  const updateStatus = useUpdateJobStatus(job);
  const deleteJob = useDeleteJob(job);
  const { isPending, isDeleting, errorMessage } = useRowMutation(job.id);
  const { isConfirming, setIsConfirming, deleteRef } = useConfirmStep();

  function handleDelete() {
    setIsConfirming(false);
    deleteJob.mutate(undefined, {
      // Only called if this page is still open. Replaces it, so that Back doesn't return to a
      // job that no longer exists.
      onSuccess: () => {
        const { to, state } = backToList(location);
        void navigate(to, { replace: true, state });
      },
    });
  }

  return (
    <>
      <div className={styles.heading} data-confirming={isConfirming || undefined}>
        <h1 className={styles.name}>{job.name}</h1>
        <div className={styles.actions}>
          {isConfirming ? (
            <DeleteConfirm
              jobName={job.name}
              onCancel={() => setIsConfirming(false)}
              onConfirm={handleDelete}
            />
          ) : (
            <IconButton
              ref={deleteRef}
              icon={Trash2}
              label={`Delete ${job.name}`}
              tooltip="Delete"
              variant="delete"
              isLoading={isDeleting}
              aria-disabled={isPending}
              onClick={() => {
                if (!isPending) setIsConfirming(true);
              }}
            />
          )}
        </div>
      </div>
      {errorMessage && (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      )}
      <dl className={styles.facts}>
        <Fact label="Status">
          <StatusMenu
            jobName={job.name}
            status={job.current_status}
            isPending={isPending}
            onChange={(status) => updateStatus.mutate(status)}
          />
        </Fact>
        <Fact label="Created" detail={<RelativeTime iso={job.created_at} now={now} />}>
          <DateTime iso={job.created_at} />
        </Fact>
        <Fact label="Updated" detail={<RelativeTime iso={job.updated_at} now={now} />}>
          <DateTime iso={job.updated_at} />
        </Fact>
        <Fact label="ID">{job.id}</Fact>
      </dl>
      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className={styles.sectionTitle}>
          Status history
        </h2>
        <StatusHistory jobId={job.id} now={now} />
      </section>
    </>
  );
}

function Fact(props: { label: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.label}>{props.label}</dt>
      <dd className={styles.value}>{props.children}</dd>
      {props.detail && <dd className={styles.detail}>{props.detail}</dd>}
    </div>
  );
}

function BackLink() {
  const { to, state } = backToList(useLocation());
  return (
    <Link to={to} state={state} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Back to jobs
    </Link>
  );
}

function JobNotFound() {
  usePageTitle("Job not found");
  const { to, state } = backToList(useLocation());
  return (
    <Notice
      icon={SearchX}
      title="Job not found"
      titleAs="h1"
      action={
        <ButtonLink to={to} state={state}>
          Back to jobs
        </ButtonLink>
      }
    >
      It may have been deleted, or the link may be wrong.
    </Notice>
  );
}
