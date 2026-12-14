# CLAUDE.md: Job Management Dashboard (take-home)

This file is the standing brief for every Claude Code session in this repo. Read it fully before
doing anything. If an instruction here conflicts with a prompt, ask before proceeding.

## 1. What this project is

A take-home assignment for a Full-Stack Engineer role: a small "Job Management Dashboard" where
users list, create, update the status of, and delete computational jobs.

- Stack: **Django + DRF + PostgreSQL** backend, **React + TypeScript (Vite)** frontend,
  **Playwright** E2E tests, everything orchestrated with **Docker Compose** and a **Makefile**.
- Target effort: about 4 hours. Favour a complete, solid core over half-finished stretch goals.
- AI use is encouraged **and must be documented** (prompts, how prompts were refined, what the
  AI got wrong and how it was fixed). See section 11.
- The original brief is at `docs/assignment.pdf` (git-ignored; never commit it).

## 2. Non-negotiable constraints (read twice)

The evaluator clones the repo on a clean Linux/macOS machine and runs **`make test`**.
**If that fails, they stop evaluating.** Therefore:

1. **Clean-machine rule.** The host has only `make`, `docker`, `docker compose` v2, `bash` and
   internet access to DockerHub. No Makefile target may need Node, Python, psql, jq, curl or
   anything else on the host. Everything runs inside containers.
2. **`make test` is self-contained and repeatable.** From a fresh clone it must build all
   images, start the stack, wait until it is healthy, run the Playwright tests, tear down, and
   **exit non-zero on any failure**. Running `make test` twice in a row must pass both times.
3. **Base images come from DockerHub only:** `postgres`, `python`, `node`, `nginx`.
   Do **not** use `mcr.microsoft.com/playwright`: that is Microsoft's registry, not DockerHub.
   The E2E image installs Chromium with `npx playwright install --with-deps chromium` on top of
   `node:22-bookworm` instead.
4. **No `.env` file is required.** Every variable in `docker-compose.yml` has a default.
   `.env.example` documents them.
5. **Do not rename the required Makefile targets:** `build`, `up`, `test`, `stop`, `clean`.
   Extra targets are fine.
6. **Lockfiles are committed** (`frontend/package-lock.json`, `e2e/package-lock.json`) because
   the Dockerfiles use `npm ci`. Python deps are pinned in `backend/requirements.txt`.
7. **Never say something works without running it.** Paste the relevant command output
   (`make test`, test runner, `tsc`) when you report a step as done.

## 3. Stack and versions (pinned Dec 2026)

| Layer      | Choice                                   | Version / image            |
|------------|------------------------------------------|----------------------------|
| Database   | PostgreSQL                               | `postgres:17-alpine`       |
| Backend    | Python, Django, DRF, django-filter, psycopg 3, gunicorn | `python:3.13-slim`, Django ~6.1, DRF ~3.18 |
| Frontend   | Vite + React + TypeScript                | build: `node:22-alpine`, serve: `nginx:stable-alpine`. TypeScript `~5.9` (typescript-eslint doesn't support 7 yet) |
| Icons      | `lucide-react` (named imports only)      | latest stable              |
| Menus, dialog | `@radix-ui/react-dropdown-menu`, `@radix-ui/react-alert-dialog` (the only Radix packages) | latest stable |
| Search, toasts | `cmdk` (header search), `sonner` (toasts) | 1.1.x, 2.0.x |
| Font       | Geist, self-hosted with `@fontsource-variable/geist` (no font CDN) | latest stable |
| Data layer | TanStack Query, TanStack Virtual         | latest stable              |
| Routing    | `react-router` 8 (data router)           | 8.5.x. Import `RouterProvider` from `react-router/dom`, the rest from `react-router` |
| E2E        | Playwright (`@playwright/test`, exact version pin, Chromium only) | 1.66.x on `node:22-bookworm` |

**Approved dependencies:** only the ones above plus dev tooling (ESLint with `@eslint/js`,
`typescript-eslint` and `eslint-plugin-react-hooks`; Prettier, Vitest, React Testing Library,
`@testing-library/user-event`, `jsdom`). **Ask before adding anything else.**
No UI component libraries apart from the unstyled packages above; styling is CSS Modules with
CSS custom properties.

## 4. Repository layout

```
.
├── CLAUDE.md
├── Makefile                  # build / up / test / stop / clean (+ helpers)
├── docker-compose.yml        # db, backend, frontend, e2e (profile "test")
├── docker-compose.dev.yml    # optional: exposes backend on :8000 for Vite dev server
├── .env.example
├── README.md
├── docs/
│   ├── ai-log.md             # curated AI write-up (phases, mistakes, decisions)
│   ├── prompt-log.md         # raw prompts, appended automatically by a hook (do not edit)
│   ├── screenshots/          # the README's screenshots
│   └── assignment.pdf        # git-ignored
├── perf/                     # measurement scripts behind the README's numbers (own README)
├── backend/
│   ├── Dockerfile, entrypoint.sh, requirements.txt
│   ├── manage.py
│   ├── config/               # Django project: settings.py, urls.py, wsgi.py
│   └── jobs/                 # the single Django app
│       ├── models.py         # Job, JobStatus, StatusType
│       ├── services.py       # create_job(), set_job_status(), update_job(), delete_job():
│       │                     # all writes go through here
│       ├── serializers.py
│       ├── views.py          # JobViewSet + health view
│       ├── filters.py, pagination.py, urls.py
│       ├── management/commands/seed_jobs.py   # bulk seed for perf demo
│       └── tests/            # test_models.py, test_api.py, test_services.py, test_health.py,
│                             # test_seed.py (+ helpers.py)
├── frontend/
│   ├── Dockerfile, nginx.conf, package.json, vite.config.ts, tsconfig*.json
│   └── src/
│       ├── api/              # client.ts (typed fetch + ApiError), jobs.ts, queryClient.ts
│       ├── types/            # job.ts (Job, StatusType, JOB_STATUSES as const)
│       ├── router.tsx        # routes: /, /jobs/:id and * (404), the last two loaded on demand
│       ├── hooks/            # useJobs, useJob, useCreateJob, useUpdateJobStatus, useDeleteJob,
│       │                     # jobsCache.ts (the cache rule, section 9), useJobSearch,
│       │                     # useAnnounceLoading, ...
│       ├── components/       # AppLayout, HeaderSearch, JobsToolbar, CreateJobRow, JobList, JobRow,
│       │                     # StatusMenu, RadioMenu, StatusHistory, DeleteJobButton, Toast, Notice,
│       │                     # Spinner, ...
│       ├── pages/            # JobsPage, JobDetailPage, NotFoundPage, CrashPage, lazyPages.ts
│       ├── utils/            # listParams.ts, listLink.ts, time.ts, pointerInput.ts,
│       │                     # searchTerm.ts
│       ├── styles/           # tokens.css (CSS variables), global.css,
│       │                     # input.module.css (text fields)
│       └── **/*.test.ts(x)   # Vitest unit tests, next to what they test (`make test-frontend`)
└── e2e/
    ├── Dockerfile, package.json, playwright.config.ts
    └── tests/                # jobs.spec.ts, list-views.spec.ts, job-detail.spec.ts, search.spec.ts
                              # (+ helpers)
```

## 5. Architecture

```
Browser ──► frontend container (nginx :80, published on host :3000)
              ├── /            → static React build (SPA fallback to index.html)
              └── /api/*       → proxy_pass http://backend:8000
                                  └── gunicorn + Django/DRF ──► db (Postgres :5432)
```

- Same origin for UI and API, so **no CORS configuration** is needed. Do not add django-cors-headers.
- The frontend calls relative URLs (`/api/jobs/`). Never hard-code hosts.
- Startup order is enforced by healthchecks: `db` healthy → `backend` healthy
  (`GET /api/health/`) → `frontend` healthy → `e2e` runs.
- The backend entrypoint runs `python manage.py migrate --noinput` and then starts gunicorn.

## 6. Data model

```python
class StatusType(models.TextChoices):
    PENDING = "PENDING"; RUNNING = "RUNNING"; COMPLETED = "COMPLETED"
    FAILED = "FAILED"; CANCELLED = "CANCELLED"

class Job(models.Model):
    name = CharField(max_length=255, db_collation="und-x-icu")  # see below
    created_at = DateTimeField(auto_now_add=True)
    updated_at = DateTimeField(auto_now=True)
    current_status = CharField(max_length=16, choices=StatusType.choices,
                               default=StatusType.PENDING)  # denormalized, see below
    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            Index(fields=["-created_at", "-id"], name="job_created_id_idx"),
            Index(fields=["current_status", "-created_at", "-id"], name="job_status_created_id_idx"),
            Index(fields=["name", "id"], name="job_name_id_idx"),
        ]

class JobStatus(models.Model):
    job = ForeignKey(Job, on_delete=CASCADE, related_name="statuses", db_index=False)
    status_type = CharField(max_length=16, choices=StatusType.choices)
    timestamp = DateTimeField(default=timezone.now)
    class Meta:
        indexes = [Index(fields=["job", "-timestamp", "-id"], name="jobstatus_job_ts_id_idx")]
        ordering = ["-timestamp", "-id"]
```

The composite indexes serve the list queries: the default newest-first list, the status
filter, and `ordering=name`/`-name`. Postgres can scan each one in either direction.

**Names sort by language rules.** `postgres:17-alpine` sorts by byte value by default, which puts
"Zebra" before "apple" and "é" after "z". The ICU collation on `Job.name` (migration `0002`) fixes
that. It is deterministic, so equality and the name cursor still work. The cost: searching a
million jobs takes 36 to 94 ms longer.

**No single-column indexes** on `created_at`, `current_status` or `JobStatus.job`
(`db_index=False`). The composite indexes already lead with those columns, so separate indexes
would only slow down writes. The FK constraint is kept. This corrected an earlier draft of this
section in Phase 1 (see `docs/ai-log.md`). Don't add these indexes back.

**Design decision: denormalized `current_status`.** The spec defines the current status as the
`status_type` of the latest `JobStatus`. `JobStatus` stays the source of truth and the full
history. `Job.current_status` is a cache of the latest value, kept in sync **only** through
`jobs/services.py`:

- `create_job(name)`: in `transaction.atomic()`, creates the Job and its initial PENDING JobStatus.
- `set_job_status(job, status_type)`: in `transaction.atomic()`:
  - It locks the job row with `select_for_update()` **before** creating the JobStatus, so the
    new row's timestamp is taken after the lock.
  - It then updates `job.current_status` and saves with
    `update_fields=["current_status", "updated_at"]`, which bumps `updated_at`.
- `update_job(job, *, name=None, status_type=None)`: the PATCH path. It renames the job and/or
  calls `set_job_status`, in one locked transaction.
- `delete_job(job)`: locks the row, then deletes it. Without the lock, a delete that overlaps a
  status change fails at commit: the new status row still points at the job (Django's foreign
  keys are deferred), and the client gets a 500. A test reproduces that overlap.
- `seed_jobs` is the one exception. For speed it writes with `bulk_create`, but it must keep the
  same invariant, and its test checks that.

Why: with millions of jobs, listing or filtering by status through a "latest child row" subquery
is expensive. An indexed column makes list, filter and sort plain index scans. A test must
assert that `current_status` always equals the latest `JobStatus`. The README must explain the
trade-off, and the alternative (a `Subquery`/`OuterRef` annotation, fine at small scale).

Other rules:
- "Latest" means ordered by `(-timestamp, -id)`; the id breaks ties.
- Deleting a Job cascades to its JobStatus rows (FK `on_delete=CASCADE`). Test this.
- `USE_TZ = True`. The API returns ISO-8601 UTC; the frontend formats with `Intl.DateTimeFormat`.

## 7. API contract

All endpoints are under `/api/`, use JSON, and return DRF's default error shapes.

**Job representation**
```json
{ "id": 42, "name": "Fluid Dynamics Simulation", "current_status": "RUNNING",
  "created_at": "2026-12-10T23:00:00Z", "updated_at": "2026-12-10T23:05:00Z" }
```

| Method | Path | Body | Success | Notes |
|---|---|---|---|---|
| GET | `/api/health/` | – | 200 `{"status":"ok"}` | Runs `SELECT 1`; returns 503 if the DB is unreachable. Used by the healthcheck. |
| GET | `/api/jobs/` | – | 200 paginated list | See query params below. |
| POST | `/api/jobs/` | `{"name": "..."}` | 201 Job | Creates an initial PENDING JobStatus. The name is trimmed, must be non-empty, max 255. Otherwise 400 `{"name": [...]}`. |
| GET | `/api/jobs/<id>/` | – | 200 Job | 404 if missing. |
| PATCH | `/api/jobs/<id>/` | `{"status_type": "RUNNING"}` and/or `{"name": "..."}` | 200 Job | A `status_type` always creates a new JobStatus, even if it equals the current one, because the spec says every update records an entry. Invalid value → 400 `{"status_type": [...]}`. `name` follows the POST rules; a rename bumps `updated_at` but records no status. Empty body → 400 `{"non_field_errors": [...]}`. 404 if missing. PUT → 405. |
| DELETE | `/api/jobs/<id>/` | – | 204 | Cascades JobStatus rows. 404 if missing. |
| GET | `/api/jobs/<id>/statuses/` | – | 200 plain list | `[{"id", "status_type", "timestamp"}]`, newest first. Not paginated. 404 if the job is missing. Two queries, however long the history. |

**List query params:**

| Param | Values | Invalid value |
|---|---|---|
| `cursor` | opaque; taken from `next`/`previous` | 404 `{"detail": "Invalid cursor"}`, also if it came from a different `ordering` |
| `page_size` | default 50, capped at 200 | non-integer or ≤ 0 falls back to 50 (DRF's leniency) |
| `status` | one of the choices | 400 `{"status": [...]}` |
| `ordering` | `-created_at` (default), `created_at`, `name`, `-name` | 400 `{"ordering": [...]}` |
| `search` | name icontains, on the text as typed. Text that looks like an id ("59", "#59", "ID 59", any case, optional space, up to 18 digits) also finds that job, as `id_match` | n/a; note it is not index-friendly at scale |

**Pagination:** a custom keyset class, `jobs/pagination.py` (`JobKeysetPagination`). It owns
ordering as well as paging, because a cursor only makes sense for the ordering it was made with.
- **Why not DRF `CursorPagination`:** DRF positions the cursor on the first ordering field only.
  It skips ties with an offset capped at 1000, which breaks `ordering=name` when many names
  repeat.
- **Cursor:** holds the full sort key `(field value, id)` plus a direction flag. Every ordering
  ends with `id`, in the same direction as the field.
- **WHERE clause:** `field <= v AND (field < v OR id < i)` (mirrored for ascending order). The
  redundant bound gives Postgres an index condition.
- **Cost:** no `COUNT(*)`, constant cost on deep pages, and stable when rows are inserted
  concurrently.
- **Response:** `{"next": url|null, "previous": url|null, "results": [...]}`.
  - With `search`, it also has `"id_match": Job|null`: the job the text names by id, on the first
    page only (no cursor), if the other filters (a status) allow it. That job is never also in
    `results`, on any page. Otherwise null. This is how the header search shows an ID match first.
  - `next` and `previous` are **relative** URLs (`/api/jobs/?cursor=…`). nginx doesn't forward
    the browser's `Host`, so the app works at any address without touching `ALLOWED_HOSTS`, and
    Django sees the host as `backend:8000`. Absolute URLs would point there. Clients should use
    the links exactly as given.
  - `previous` is null on the first page and present on any page reached through a cursor
    (the same approximation as DRF).
- **Never** fall back to offset pagination.

The list endpoint runs exactly **one** SQL query per page, whatever the page size, cursor or
filter. The tests assert this with `assertNumQueries(1)`. The first page of a search that looks
like an id adds one primary-key lookup before it (`assertNumQueries(2)`).

## 8. Backend conventions

- Business logic goes in `services.py`. Views and serializers stay thin. Serializers validate
  input; views call services.
- Use a `ModelViewSet` (or explicit generic views) with a router. Set `http_method_names` so
  only the methods in the contract are exposed (no PUT).
- Settings come from env vars with safe defaults: `DJANGO_SECRET_KEY`, `DJANGO_DEBUG` (default
  off), `DJANGO_ALLOWED_HOSTS`, `POSTGRES_*`. Leave the Django admin out unless it is needed.
- Set DRF `DEFAULT_RENDERER_CLASSES` to JSON only. The browsable API needs static files that
  are not served with DEBUG off.
- Logging goes to stdout. gunicorn: `--workers 3 --access-logfile -`.
- Tests use `APITestCase` and cover: create → PENDING status row exists; PATCH creates a new
  row and updates `current_status`; invalid status → 400; empty or whitespace name → 400;
  delete cascades; list returns the latest status; pagination works; filter by status; query
  count bound.
- Run them with `make test-backend` (runs inside Docker against Postgres). It first runs
  `makemigrations --check`, so a model change without a migration fails the target.
- `seed_jobs --count N` management command: `bulk_create` in batches of about 10k, with
  realistic random statuses and timestamps. Each status lasts 1 min to 10 h, and about 7% of jobs
  fail and are retried. Used for the performance work, and by `make seed COUNT=N` (default 200),
  which seeds the stack from `make up` and prints a message if it isn't running.

## 9. Frontend conventions

- `tsconfig`: `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true`.
  No `any`. No `!` non-null assertions without a comment explaining why.
- Status values have one source: `export const JOB_STATUSES = ["PENDING", ...] as const;
  export type StatusType = typeof JOB_STATUSES[number];`
- `api/client.ts`: a small typed `request<T>()` wrapper around `fetch`. It throws an `ApiError`
  carrying `status`, a message and DRF field errors. Network failures become `ApiError`s too.
- Data fetching uses TanStack Query:
  - `useJobs(filters)` → `useInfiniteQuery` following `next` cursors.
  - Status changes are optimistic, with rollback and an error message on failure.
- **Cache rule** (`hooks/jobsCache.ts`), because a refetch reloads every page loaded so far:
  - **Default view** (no filter, newest first): edit the cache in place. Don't refetch.
  - **Filtered or sorted views:** edit in place so the pill changes at once, then refetch after
    the server answers. Only the server knows if a job still belongs there, and where.
  - If several status changes overlap, only the last one to finish refetches. Earlier, it would
    bring back the old status of the others.
  - Deletes are edited in place in every view: removing a row is always right.
  - Lists count as fresh for 30 s, so going back to one doesn't reload it.
- **Routes:** `/`, `/jobs/:id`, and `*` for "Page not found". nginx serves the app for all of them
  with HTTP 200, so the 404 is only in the UI.
- **The view lives in the URL:** `/?status=FAILED&ordering=name`. Unknown values count as the
  default and never reach the API. Defaults are left out. Never copy these into React state.
- **Back to the list:** the link from a job keeps the filter, sort and scroll position. `JobList`
  saves its row heights per view, because rows on phones are taller than the first estimate.
- **Times** use short units everywhere, from `utils/time.ts` (not `Intl`): "3h ago", "2h 14m",
  "under 1m". Each row shows "ID {id} · created 3h ago" under the job's name, like the "ID" on
  its page.
- **Timeline wording:** PENDING and RUNNING show "for 2h 14m so far" when current. COMPLETED, FAILED
  and CANCELLED show when they happened ("3d ago"). Earlier entries show how long they lasted.
- **Toasts** (`showToast()` in `components/Toast.tsx`, on Sonner) are for successful actions only;
  errors stay next to what failed. Send them from the mutation's own options, so they still show if
  the row is gone. They stack bottom right, one line each, with long names cut by CSS only. Sonner's
  list is the one live region that announces them; our own `role="status"` region
  (`LoadingAnnouncer`) is for "Loading…" messages only.
- **Header** (sticky, on every page): the Layers logo in the text colour and "Job Management
  Dashboard" on the left, the search bar on the right. On phones the title wraps onto two lines
  rather than being cut, the bar keeps at least 9.5rem, and the title shrinks to its logo while the
  results are open. `html { scroll-padding-top }` keeps focused elements clear of the header, and
  `RadioMenu` closes once its pill slides under it (a pixel `rootMargin`, because
  IntersectionObserver takes no CSS variables).
- **Blue is a small accent:** focus rings, the focused field's border and running jobs. No filled
  blue buttons. The favicon is a black tile with a white stack, with a light edge on dark tabs.
- **Search** (`HeaderSearch`, cmdk): always visible, "Search jobs…" with the ⌘K (Mac) / Ctrl K hint
  inside (not on phones, and gone once there is text). A click in the bar, typing, ⌘K / Ctrl K, or
  "/" when not typing opens the results; not while a dialog or menu is open. From 3 characters and
  a 200 ms pause it asks `/api/jobs/?search=…&page_size=10` (newest first) and says when there are
  more. An ID ("59", "#59", "ID 59", `utils/searchTerm.ts`, the backend's rule) searches from its
  first digit: the response's `id_match` comes first, labelled "ID 59", then the name matches. The
  hint stays on one line at desktop widths, or the panel covers the toolbar's buttons. Arrows and
  Enter or a click open the job. Escape clears, then closes the results; focus
  stays in the bar, where typing reopens them. A press elsewhere (on pointer down), or Tab out,
  closes them and empties the bar. Enter does nothing while the results are for an earlier term
  (`data-stale` on the list). cmdk settings: `shouldFilter={false}`, items valued by job id
  (names repeat), `vimBindings={false}`. cmdk always renders `aria-expanded="true"`, so
  `HeaderSearch` sets it itself. Home and End move the cursor. Opening a job from search keeps the way back to the list.
- **Create** (`CreateJobRow`, on the list page only): "New job" (outlined, after the sort menu)
  slides open a full-width row below the toolbar, a "Job name" field and a Create button (300 ms
  ease-out, none under reduced motion). New job only opens it, or moves focus back into it; it
  never closes it. Enter or Create creates. The row stays open after a create, and closes with
  Escape or a click elsewhere only when empty, so a half-typed name survives. A click elsewhere
  closes it on `click`, not pointer down: closing moves everything below it up, and the click would
  land on something else. Openers carry `data-opens-create`. While closed the row is `inert` and,
  once it has slid shut, `visibility: hidden` (clipping alone would leave it focusable and
  "visible" to Playwright). The empty list's "Create your first job" opens it.
- **Page titles:** `usePageTitle("Jobs")` → "Jobs · Job Management Dashboard".
- **Large lists:** render with TanStack Virtual and fetch the next page when the user scrolls
  near the end. Never load everything.
- Form validation: the trimmed name is required, max 255. Show an inline error with
  `aria-describedby`. Ignore submits while the request is pending. Clear the field on success.
  Map server 400 field errors onto the field.
- Error handling: a list load failure shows an `ErrorBanner` with a Retry button, which shows a
  spinner and `aria-busy` while it retries. A failed mutation shows a message on the row or near
  the form. Use `role="alert"` / `aria-live`.
- Delete: the trash button (on each row and on the job's page) opens a Radix AlertDialog
  (`DeleteJobButton`), **not** `window.confirm`, which blocks automation. It reads "Delete {name}?
  This also deletes its status history." with Cancel and Delete. Focus starts on Cancel, so a
  double Enter can't delete; Escape cancels; focus goes back to the trash button, and to the list's
  heading once the row has gone. `html body[data-scroll-locked]` keeps no margin, so the page doesn't
  shift while the dialog is open.
- Status is shown as text plus colour (a `StatusBadge`), never colour alone.
- Changing status: the pill opens a `StatusMenu` (Radix). Save only when an item is chosen. Don't
  use a native `<select>`: a stray key on a closed one saves a status and adds a history row.
- Styling: CSS Modules with design tokens in `styles/tokens.css`. Clean, responsive (usable at
  375px wide), visible focus states, loading skeletons, an empty state.
- Testability: prefer accessible roles and labels. Add `data-testid` only where roles are
  ambiguous (e.g. `data-testid="job-row"` with `data-job-id`).
  - Accessible names: "Search jobs" (the `combobox`; `aria-expanded` follows the results),
    "Search results" (`listbox` of `option`s), "New job" (`aria-expanded`, `aria-controls` the
    row), "Job name" (its field), "Create" (use `exact: true`), "Create your first job",
    "Status for {name}" (opens the menu; its items are `menuitemradio`, named by status label),
    "Delete {name}" (the trash button), then the `alertdialog` "Delete {name}?" with "Cancel" and
    "Delete".
  - Also: the job's name (link to its page), "Filter by status" (navigation; its links are named by
    status label or "All", and the selected one has `aria-current="true"`), "Sort: {label}" (opens a
    menu of `menuitemradio`), "Back to jobs", "Status history" (list), "Dismiss" (in a toast).
    Toasts have `data-testid="toast"`.
  - Playwright won't click a button with `aria-disabled="true"`: it waits for it to be enabled.
  - A click on Create while the row is still sliding open works, but Playwright may scroll the page
    to make it. Wait for the slide before a screenshot.
  - The pill shows a new status before it is saved. The status button has `aria-busy="true"` until
    the server answers, and a failed save rolls the text back. To prove a save, wait for the new
    text, then `aria-busy="false"`, then check the text again. In a filtered view the row may leave
    once it is saved, so wait for the toast instead.
  - After a status is chosen, Radix moves focus back to the pill about 15 ms later. `RadioMenu` skips
    that if focus has already moved somewhere else (the likely cause of a toast missing in 1 run in 25
    in Phase 5a). Keys sent right after a menu opens can still be lost: wait for the focused item
    before the next key.
- Unit tests (Vitest, React Testing Library, jsdom) sit next to what they test as
  `*.test.ts(x)`. `make test-frontend` runs them in the frontend's build image; they are not part
  of `make test`. They are type-checked and linted with the app, and never imported by it, so they
  stay out of the bundle. No jest-dom: assert with plain DOM properties. Import `describe`, `it`
  and the rest from `vitest` (no globals), so call RTL's `cleanup` in `afterEach`. Component tests
  start with `// @vitest-environment jsdom`.
- Local hot-reload dev (optional, needs Node on the host): `make dev-backend` starts db and
  backend with port 8000 published, then `cd frontend && npm run dev`. `vite.config.ts` proxies
  `/api` → `http://localhost:8000`.

## 10. E2E tests (Playwright)

- `e2e/` is its own npm package with an **exact** `@playwright/test` version and a committed
  lockfile. Chromium only. `baseURL` comes from `process.env.BASE_URL`, defaulting to
  `http://localhost:3000` for running against `make up`.
- Config: `fullyParallel: false` (one shared DB), `retries: 0` (a flaky test is a bug to fix,
  not to hide), `reporter: [["list"], ["html", { open: "never" }]]`, `trace: "retain-on-failure"`,
  `expect: { timeout: 10_000 }` (headroom for a slow machine; the longest designed wait is ~1.2 s).
- Wait for the page to be ready before keyboard shortcuts: `waitForJobList` (helpers) after
  `goto`, because the global key listeners are added in an effect.
- Click "elsewhere" by window position (`page.mouse.click`), not on `body`: with few jobs the body
  is shorter than the window and the click lands on `<html>`. Run a new test alone on an empty
  database once, so it can't depend on other tests' data.
- Each test creates its own data with unique names (`E2E ${Date.now()}-${random}`) and never
  relies on what other tests did or on list position, except "newest first".
- Use web-first assertions (`await expect(locator).toHaveText(...)`). **Never** use
  `waitForTimeout`.
- Required flows:
  1. Create a job → it appears in the list with status PENDING.
  2. Change its status → the new status shows, and still shows after `page.reload()` (proves
     it persisted).
  3. Delete a job → it disappears, and stays gone after reload.
  4. Submitting an empty or whitespace name shows a validation error and sends no request.
  5. API failure → an error message is shown (use `page.route` to return a 500). A failed create
     shows a 400's message on the field and a 500's under it, and keeps the name.
  6. Filter by status → a job whose status changes leaves the view, with a toast. The filter
     survives a reload, and Back returns to the previous view.
  7. Sort by name → the order is right, survives a reload, and a new job goes to its place.
  8. Open a job → its history grows with each status change and is complete after a reload. The back
     link keeps the filter.
  9. Delete from a job's page → back on the list, with a toast.
  10. A missing job and an unknown URL → a 404 page with a way back.
  11. Search → by click, Ctrl K and "/"; arrows and Enter open a job (also one of two with the same
      name); no results, an error with Retry (by click, and by Tab and Enter), Enter ignored
      while results are stale; "ID <id>" and Enter opens that job, and a number (or "#<id>") lists
      the job with that ID first, then names containing it.
  12. Create: New job opens the row without submitting it (even on a double-click), a draft survives
      Escape, a search and a click elsewhere, an empty row closes on a click elsewhere without
      stealing that click, and the empty list's button opens the row.
  13. The list loads its next pages through each page's `next` link (`page.route` cuts the first
      page to two rows, so the suite never needs 50 jobs).
- Check for flakiness with `make test && make test`.

## 11. How to work in this repo (Claude Code)

- **Plan first** for anything bigger than a small fix: list files to touch, approach and
  risks, then implement.
- Work in phases, one prompt each (`docs/ai-log.md` has a section per phase). Make small,
  focused commits using Conventional Commits (`feat(backend): ...`, `test(e2e): ...`).
  **Never `git push`.**
- After each phase, run what applies (`make test`, `make test-backend`, `make test-frontend`,
  `make lint`) and report the real output.
- **AI log duty.** At the end of each phase, append a section to `docs/ai-log.md` with: the
  goal, what you did, **anything you got wrong or had to redo and how it was caught**,
  decisions that need the human's review, and anything left unverified. Be honest and
  specific; the human edits this into the README write-up.
- Do not edit `docs/prompt-log.md`. A hook appends the human's raw prompts there.
- If the same command fails twice, stop and explain the problem and options instead of trying
  random fixes.
- Do not change constraints in section 2, the Makefile target names, or the API contract
  without asking.
- Keep code readable over clever. Small functions, clear names, comments only where intent is
  not obvious.

## 12. Definition of done

- [x] Fresh clone → `make test` passes, **twice in a row**, and fails loudly when a test fails.
- [ ] `make build`, `make up` (app on http://localhost:3000), `make stop` and `make clean` all work.
- [x] All core requirements: models, 4 endpoints, auto PENDING, status history rows, cascade
      delete, Postgres, list, create, update status, delete, error handling, client validation,
      dynamic UI, styling.
- [x] Backend and frontend unit tests pass (`make test-backend`, `make test-frontend`).
      TypeScript compiles with no errors. Lint is clean (`make lint`).
- [ ] README has: setup/run/test steps, architecture, API summary, **performance
      considerations**, trade-offs and what I'd do next, **time spent**, **AI usage and prompt
      engineering write-up**.
- [x] No secrets, `.env`, `node_modules`, build output or `docs/assignment.pdf` committed.

## 13. Known pitfalls (check these)

- nginx exits at startup if it cannot resolve `backend`. The frontend `depends_on` a healthy backend.
- `DJANGO_DEBUG=0` requires `ALLOWED_HOSTS` to include `localhost`, `127.0.0.1`, `backend`, `frontend`.
- Shell scripts must have LF line endings and be executable (`.gitattributes` enforces LF).
- Use `docker compose` (v2), never `docker-compose`.
- `make test` runs as a separate Compose project (`jobdash-test`) with a fresh database, so it does
  not clash with a running `make up` stack on port 3000. Docker picks a free host port for it (the
  E2E container reaches `http://frontend` inside Docker); `KEEP_STACK=1` publishes it on 3100.
  If the stack isn't healthy after `STARTUP_TIMEOUT` seconds (300), it prints the logs and fails.
  On failure the Playwright report and traces are copied to `e2e/playwright-report` and
  `e2e/test-results`.
- The db health check uses TCP (`pg_isready -h 127.0.0.1`): on a fresh volume, Postgres first
  runs a temporary server on the Unix socket only, which would pass a socket check too early.
- Apple Silicon: all chosen images are multi-arch and `psycopg[binary]` ships arm64 wheels.
  Do not add `platform:` overrides.
- Do not `COPY` `node_modules` into images (see `.dockerignore`).
