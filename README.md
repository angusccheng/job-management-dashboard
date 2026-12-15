# Job Management Dashboard

A small full-stack app for viewing, creating, updating and deleting computational jobs.
Django + DRF + PostgreSQL backend, React + TypeScript (Vite) frontend, Playwright E2E tests,
all orchestrated with Docker Compose.

## What's included

Every core requirement in the brief, and all five stretch goals:

| From the brief | Where |
|---|---|
| Django project with one app; `Job` and `JobStatus` models; PostgreSQL | `backend/`, see [Architecture](#architecture) |
| `GET`, `POST`, `PATCH`, `DELETE /api/jobs/`, with the current status, an initial Pending status, a new status entry per update, and history deleted with the job | [API](#api) |
| React + TypeScript (Vite): list with name and status, create form with validation, status changes, delete, error messages, live updates, styling | `frontend/`, see [Using the app](#using-the-app) |
| Playwright E2E tests | 27 tests, run by `make test` ([Testing](#testing)) |
| Dockerfiles, `docker-compose.yml`, Makefile with `build`, `up`, `test`, `stop`, `clean` | repo root, see [Quick start](#quick-start) |
| Performance with millions of jobs | [Performance considerations](#performance-considerations), measured with 1,000,000 jobs |
| Stretch: status history view | A job's page |
| Stretch: filtering and sorting | The status links and Sort menu above the list |
| Stretch: job details page with its own URL | `/jobs/<id>` |
| Stretch: frontend unit tests | 75 Vitest tests, `make test-frontend`. The create form is tested with React Testing Library |
| Stretch: backend unit tests | 72 tests, `make test-backend` |
| Time spent; prompt engineering write-up | [Time spent](#time-spent), [AI usage](#ai-usage-and-prompt-engineering) |

## Requirements

Only `make`, `docker` and `docker compose` v2 (plus `bash`). Nothing else is installed on the host.

## Quick start

```bash
make test    # build everything, start a fresh isolated stack, run the E2E tests, tear down
make up      # run the app at http://localhost:3000
make seed    # add 200 sample jobs to it (make seed COUNT=1000 for more)
make stop    # stop containers (data kept)
make clean   # remove containers, volumes, networks and built images
```

| Command | What it does |
|---|---|
| `make build` | Builds the backend, frontend and e2e images |
| `make up` | Starts db + backend + frontend and waits until all are healthy |
| `make seed` | Adds `COUNT` sample jobs (200 by default) with random status histories to the app started by `make up`. `make test` uses its own stack and never sees them |
| `make test` | Runs the Playwright E2E suite against a **fresh, isolated** stack (project `jobdash-test`, on a free port Docker picks). Exits non-zero on failure, and then copies the report and traces to `e2e/playwright-report` and `e2e/test-results`. Fails with the logs if the stack isn't healthy within `STARTUP_TIMEOUT` seconds (300). `KEEP_STACK=1 make test` leaves it running on port 3100 for debugging. |
| `make stop` | Stops running containers |
| `make clean` | Removes containers, volumes, networks and locally built images for all stacks |
| `make test-backend` | Django unit tests inside Docker against Postgres |
| `make test-frontend` | Frontend unit tests (Vitest) inside Docker. Not part of `make test` |
| `make lint` | ESLint and TypeScript for the frontend, TypeScript for the E2E tests, inside Docker |
| `make logs` / `make ps` | Follow logs / show status |
| `make help` | Lists all commands |

## Using the app

Open http://localhost:3000 after `make up`. To try the filters, sort, search and status history
straight away, run `make seed` as well. It adds 200 sample jobs from the last 90 days
(`make seed COUNT=1000` for more), and about 7% of them failed and were retried, so their pages show
a longer history.

- **The list** shows the newest jobs first, each with its status, ID and age. Scrolling loads more.
- **Create:** "New job", at the right of the toolbar, opens a row with a "Job name" field. Enter or
  Create adds the job as Pending. The row stays open for the next name, and closes with Escape or a
  click elsewhere once it's empty. On an empty list, "Create your first job" opens it.
- **Change a status:** click a job's status pill and pick any of the five statuses. The new status
  shows at once and is saved in the background. If saving fails, it goes back and the row says why.
- **Delete:** the trash button on a row, or on the job's page, asks for confirmation first.
- **Filter and sort:** the status links and the Sort menu above the list. The view is in the URL, so
  a reload, Back or a shared link keeps it.
- **Search:** the bar in the header, or ⌘K / Ctrl K or "/". From three letters it shows the ten
  newest jobs whose name contains the text. An ID ("59", "#59" or "ID 59") works from the first digit:
  the job with that ID comes first, labelled "ID 59", then the names that contain the text, so "#59"
  also finds a job named "Run #59". Arrows and Enter, or a click, open the job.
- **A job's page:** click its name. It shows the job, its full status history with how long each
  status lasted, and the same status and delete controls. "Back to jobs" returns to the same view
  and scroll position.
- A toast confirms each successful action. Errors stay next to what failed, with a Retry where it
  makes sense.

### Screenshots

With `make seed` data, 1280 px wide.

**The list, filtered to running jobs**

![The job list filtered to Running: each row has the job's name, its ID and age, a Running pill and a delete button](docs/screenshots/list-filtered.png)

**A job's page: it failed and was retried before it completed**

![A job's page with its status history: Pending, Running, Failed, Running, Completed, each with how long it lasted](docs/screenshots/job-history.png)

**Search from the header: "12" finds the job with ID 12 first, then the names that contain 12**

![The header's search bar with "12" typed: the job labelled ID 12 first, then jobs whose names contain 12, each with its status](docs/screenshots/search.png)

## Architecture

```
Browser ──► frontend (nginx) ── /      → React build
                             └─ /api/* → backend (gunicorn + Django/DRF) ──► PostgreSQL
```

Four containers in one Compose file: `db` (`postgres:17-alpine`), `backend` (`python:3.13-slim`),
`frontend` (built with `node:22-alpine`, served by `nginx:stable-alpine`) and `e2e` (Playwright's
Chromium on `node:22-bookworm`, only for `make test`). Health checks start them in order. The page
and the API share one origin through nginx, so there is no CORS setup.

**Backend** (one Django app, `jobs`):

- `models.py`: `Job` and `JobStatus`, with composite indexes that match the list queries.
- `services.py`: every write (create, change status, rename, delete) runs in a transaction, and a
  change to an existing job locks its row first. This is the only code that keeps
  `Job.current_status` in step with the history.
- `serializers.py` validates input; `views.py` stays thin and calls the services.
- `pagination.py`: keyset pagination, which also owns the ordering (see below). `filters.py`: the
  status filter and search.

**Frontend** (React 19, TypeScript, Vite):

- `api/`: a typed `fetch` wrapper that turns every failure into an `ApiError`, and one function
  per endpoint.
- `hooks/`: TanStack Query hooks. The list is an infinite query that follows the `next` links.
  Status changes are optimistic, with rollback. `jobsCache.ts` decides when a change edits the
  cached lists in place and when they are refetched.
- `pages/` and `components/`: the list page (toolbar, create row, virtualized list), the job's
  page and a 404 page. The job's page and the 404 page load on demand.
- The filter and sort live in the URL, never in React state.
- Styling is CSS Modules with design tokens. Menus and the delete dialog use Radix (unstyled),
  search uses `cmdk`, and toasts `sonner`.

## API

All endpoints are under `/api/`, send and receive JSON, and return DRF's usual error shapes: a 400
names the field, as in `{"name": ["..."]}`, and a 404 is `{"detail": "..."}`.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/api/health/` | – | 200 `{"status": "ok"}`, or 503 if the database is unreachable |
| GET | `/api/jobs/` | – | 200, one page of jobs (below) |
| POST | `/api/jobs/` | `{"name": "..."}` | 201, the job, with a first Pending status |
| GET | `/api/jobs/<id>/` | – | 200, the job |
| PATCH | `/api/jobs/<id>/` | `{"status_type": "RUNNING"}` and/or `{"name": "..."}` | 200, the job |
| DELETE | `/api/jobs/<id>/` | – | 204. Its status history goes too |
| GET | `/api/jobs/<id>/statuses/` | – | 200, the status history, newest first |

A job looks like this:

```json
{ "id": 42, "name": "Fluid Dynamics Simulation", "current_status": "RUNNING",
  "created_at": "2026-12-10T23:00:00Z", "updated_at": "2026-12-10T23:05:00Z" }
```

- **The list is paged.** A page is `{"next": url|null, "previous": url|null, "results": [...]}`,
  with 50 jobs by default (`page_size`, at most 200). To list every job, follow `next` until it is
  null. With millions of jobs, one response with all of them isn't practical. The pages use keyset
  cursors rather than `OFFSET`, so a deep page costs the same as the first. `next` and `previous` are
  relative URLs, to be used as given.
- **List parameters:** `status` (one of the five), `ordering` (`-created_at`, the default,
  `created_at`, `name` or `-name`) and `search` (part of the name, any case). An unknown status or
  ordering is a 400. A cursor only works with the ordering it came from.
- **Search by ID:** with `search`, the response also has `id_match`. When the text looks like an ID
  ("59", "#59" or "ID 59"), that's the job with that ID, on the first page; it's left out of
  `results`, which hold the name matches for the text as typed. Otherwise it's null.
- **Every status change is recorded.** A PATCH with `status_type` always adds a history entry, even
  for the status the job already has. A PATCH with only `name` renames the job and records no status:
  a rename isn't a status update. The UI doesn't rename jobs.
- **Names** are trimmed, must not be empty, and can be up to 255 characters. They sort by language
  rules ("apple" before "Zebra"), not byte value.
- **`current_status` is a stored copy.** The brief defines a job's current status as its latest
  `JobStatus`. That table stays the full history and the source of truth; `Job.current_status` copies
  the latest entry. Both are written in one transaction, with the job locked, so listing, filtering
  and sorting by status are plain index scans. A test checks that the copy always matches the
  history. The alternative is to compute the status in each query, with a `Subquery`/`OuterRef`
  annotation on the latest `JobStatus`. That needs no copy and is fine for small tables, but
  filtering a million jobs by status then has to look up each job's latest entry. With a status no job
  has, that took about 3 seconds instead of 0.01 ms (see the performance section).

## Testing

| Command | What runs | Tests |
|---|---|---|
| `make test` | Playwright, in Chromium, against a fresh stack with its own database | 27 |
| `make test-backend` | Django tests against Postgres, after checking no migration is missing | 72 |
| `make test-frontend` | Vitest unit tests | 75 |
| `make lint` | ESLint and TypeScript for the frontend, TypeScript for the E2E tests | – |

**End to end** (`e2e/tests/`):

- Creating a job (it shows as Pending), changing its status and deleting it, each still true after
  a reload.
- An empty or whitespace name shows an error and sends nothing. A create the server rejects shows its
  error, and keeps the name.
- A failed list load shows an error, and Retry recovers.
- Filtering and sorting: a job leaves a filtered view when its status changes, and a new job goes to
  its place in name order. The view survives a reload, and Back returns to the previous one.
- Loading more pages as the list scrolls.
- A job's page: its history grows with each change, deleting from it, and the way back keeps the view.
- Missing jobs and unknown URLs show a 404 page.
- Search: opening it by click and shortcut, keyboard choice, repeated names, no results, an error
  with Retry by mouse and keyboard, Enter ignored while results are out of date, and search by ID
  ("ID 59" and Enter opens it; a number lists the job with that ID first).
- The create row: opening without submitting, a draft that survives, and closing on a click elsewhere
  without taking that click.

The tests create their own uniquely named jobs and don't depend on each other or on order, except
"newest first". There are no retries and no fixed waits. Each test added in the final review was also
run against code broken on purpose, to see it fail.

**Backend** (`backend/jobs/tests/`): creating adds a Pending status; every status change adds a
history entry and updates `current_status`; the copy always matches the latest entry, including for
seeded data; invalid input gives 400s; deletes remove the history, including a delete that overlaps
a status change; pagination, filters and ordering, with one SQL query per list page (two on the first page of a
search by ID: the ID lookup, then the page); search by ID.

**Frontend** (`*.test.ts(x)` in `frontend/src/`): the time formats, reading and writing the view in
the URL, telling a job ID from a name in search, the cache edits, and the create form's validation
(the one component test, with React Testing Library).

## Performance considerations

The list is designed to stay fast with millions of jobs. I measured it with 1,000,000 jobs and 2.5
million status entries. The scripts and instructions are in [`perf/`](perf/README.md). The timings
below were taken before 14 Dec, when `seed_jobs` gained retry histories and new job names, and I
didn't take them again: the same seed command now makes about 2.7 million status entries.

### What was implemented, and why

- **Keyset pagination.** Each page continues from the last row of the previous one, so page 10,000 costs
  the same as page 1. With `OFFSET`, Postgres reads and throws away every row before the page.
- **Composite indexes that match the queries.** There is one each for newest first, status + newest
  first, and name. Each includes `id` to break ties, and Postgres can read it in both directions.
- **Denormalized `current_status`.** `JobStatus` holds the full history, and `Job` keeps a copy of the
  latest status so it can be indexed. Both are written in one transaction.
- **No `COUNT(*)`.** The API fetches one extra row to see whether there is another page. A count would add
  about 20 ms to every request, and more as the table grows.
- **Virtualized infinite scroll.** Only the rows near the window are in the DOM, and the next page loads
  before the user reaches the end.
- **Cache edits instead of refetching.** In the default view, the frontend updates the changed job in
  memory. Refetching would reload every page scrolled so far. Filtered and sorted views do refetch after a
  change, because the job may no longer belong there or may have moved (see the limits below).
- **Going back doesn't reload the list.** Lists count as fresh for 30 seconds, so returning from a job's page
  shows the same rows at the same scroll position, without a request.
- **Search asks for little.** The header's search waits for three letters (or an ID's first digit) and a 200 ms
  pause in typing, then asks for the 10 newest matches. An ID adds one primary-key lookup. Its results are never
  reused from an earlier search, because statuses change.
- **The first download is split.** React and the router are a file of their own (318 kB, 100 kB gzipped), which
  browsers can keep across releases, and the app is another (254 kB, 80 kB gzipped). The job page and the 404
  page load when first needed, and the list fetches the job page while the browser is idle. Every file is under
  Vite's 500 kB warning, with the limit unchanged. Before this, one file held everything: 516 kB (164 kB
  gzipped) before this round, and 558 kB (175 kB) once toasts, the dialog and the header's create were added,
  before search. All the files together are now about 577 kB, so the split moves code rather than removing
  it. The two lazy pages are only 4.6 kB.

### Measured with 1,000,000 jobs

In Docker on my Mac (Apple M6, 12 CPUs and 8 GB for Docker, default Postgres settings). Times are for whole
requests through nginx, sent one at a time from inside the Docker network, with the data already cached.

| Request | Median | p95 | Rows read |
|---|---|---|---|
| Newest first: first page | 1.1 ms | 2.1 ms | 51 |
| Newest first: from row 500,000 | 1.4 ms | 1.8 ms | 52 |
| Status filter: first page / from row 60,000 | 1.0 / 1.3 ms | 1.3 / 1.5 ms | 51 / 52 |
| Sort by name: first page / from row 500,000 | 1.0 / 1.3 ms | 1.3 / 1.9 ms | 51 / 52 |
| Status filter + sort by name: first page | 1.1 ms | 1.4 ms | 413 |
| Search: common word / no match | 85 / 428 ms | 90 / 448 ms | 1,000,000 |
| One job's status history | 0.9 ms | 1.4 ms | 3 |
| Create / change status / delete | 0.9 / 1.7 / 1.1 ms | 1.2 / 2.4 / 1.7 ms | – |

The alternatives, as database time only:

| | Used here | Alternative |
|---|---|---|
| Page at row 500,000 | 0.02 ms (keyset) | 115 ms (`OFFSET`) |
| Filter by a common status | 0.02 ms (`current_status`) | 0.45 ms (look up each job's latest status) |
| Filter by a status no job has | 0.01 ms (`current_status`) | 2,984 ms (look up each job's latest status) |

**Scrolling** through 5,000 jobs in Chromium, twice at each of two speeds: at most 29 rows in the DOM and no
visible loading. The longest frame varied from 33 to 133 ms between runs, with 0 to 9 frames over 50 ms in
scrolls of 27 to 140 seconds (earlier versions of the app measured 34 to 67 ms). Memory grew from 4.8 to
7.9 MB at most. Changing a status with all 5,000 loaded sent one request.

### Trade-offs and limits

- **Search scans the whole table,** because a normal index can't find text in the middle of a name. It's the
  only slow query. The header's search uses it, so with a million jobs each search takes 85 to 430 ms.
- **Sorting names properly made search slower.** By default, this Postgres image sorts by byte value: "Zebra"
  before "apple", and "é" after "z". The name column now uses language rules (an ICU collation). Sorting is as
  fast as before. Search became slower: on the same data, a common word took 98 ms instead of 62 ms, and a
  search with no match 462 ms instead of 369 ms (database time).
- **A change in a filtered or sorted view reloads every page loaded so far.** After scrolling past 1,000 jobs,
  one status change reloaded 21 pages (44 kB) in about 0.3 s. The new status still shows at once. On a slow
  network, the row would take longer to leave the view.
- **Status filter + sort by name has no index of its own.** Postgres reads jobs in name order and skips the
  other statuses. That's fine when a status is common. With a status on 0.8% of jobs, it read about 6,000
  rows in 1 ms. At 0.08%, it fetched all 846 matches and sorted them, in 8.4 ms. The cost grows with the
  table, but I didn't think this justified a fourth index yet.
- **`current_status` is a copy, so it could drift.** All API writes go through one service that locks the job
  and updates both, but nothing in the database enforces that. A manual SQL update could break it.
- **Indexes cost space and write time.** The three list indexes take 167 MB, for a 92 MB table.
- **Not measured:** many users at once, data that isn't cached, slower disks or networks, and a real screen
  (the scroll test uses headless Chromium, without a GPU).

### What I'd do next at larger scale

1. **Add a trigram index for search.** Tested here: a search with no match drops from 428 ms to 0.6 ms, for
   45 MB of disk. A common word took 1.4 ms with it, measured before names got their language-aware
   collation (85 ms without the index now); only the no-match case was measured again after. It needs at
   least three letters to help, which is why the search waits for three.
2. **Load-test with concurrent users,** then size the gunicorn workers and add connection pooling.
3. **Check `current_status` against the history regularly,** or enforce it with a database trigger.
4. **Archive or partition old `JobStatus` rows.** It's the larger table and only ever grows.
5. **Limit how many pages the browser keeps.** Every page scrolled so far stays in memory.

## Trade-offs and what I'd do next

The performance trade-offs, and what I'd do at larger scale, are in the section above. Beyond those:

- **A paged list, not one response with every job.** "List all jobs" means scrolling, or following `next`
  in the API.
- **The create form is behind "New job",** which opens a row under the toolbar. It is only on the list
  page, so a half-typed name is lost when you open a job.
- **No sign-in and no permissions.** Anyone who can reach the app can change or delete any job.
- **Other people's changes don't appear by themselves.** A list refreshes when you come back to it after
  more than 30 seconds, or reload. Live updates would need polling or a push channel.
- **Errors outside DRF come back as HTML,** such as a crash in Django itself. The frontend handles them, but
  a JSON error handler would be tidier for other API clients.

### Left out on purpose

These were planned with the header search, and set aside so that this round needed no migration and no
API change:

- **A trigram index for search:** the first item in "What I'd do next at larger scale" above.
- **A `status_changed_at` field,** for "Running for 2h" in the list: needs a migration and a backfill from
  the history, and it would be one more copy of the history to keep in sync. The job's page already shows
  this from the history.
- **Choosing several statuses at once in the filter:** changes the API, and each combination of statuses
  needs its query plans measured, as the single-status filter was.

## Time spent

About 6.5 hours of my own active time over four days: writing prompts, reviewing and
correcting plans, checking results and testing the app. Claude Code worked unattended
between my prompts, and that time isn't included.

| Phase | Dates | Hours |
|---|---|---|
| 0. Walking skeleton (`make test` from a fresh clone) | 11 Dec | 0.5 |
| 1. Backend: models, services, API, tests | 11 Dec | 1 |
| 2. Frontend | 12 Dec | 0.75 |
| 3. E2E tests | 12 Dec | 0.75 |
| 4. Performance with 1,000,000 jobs | 12 Dec | 1 |
| 5. Filters, job page, history, search, design | 12–13 Dec | 1 |
| 6. Review, fixes and this README | 13–14 Dec | 1.5 |

## AI usage and prompt engineering

**Tools.** Claude (chat) to read the brief, plan, and write the starting files: `CLAUDE.md`, the
Makefile, the Compose file and the Dockerfiles. Claude Code for everything after that.
Model: Claude Opus 5.5, in Claude Code (mostly at High or Extra effort) and in Claude chat
(Medium effort) for planning, design mockups and reviewing plans before approving them.

**Approach.**

- [`CLAUDE.md`](CLAUDE.md) is a standing brief that every session reads first: the hard constraints
  (the clean-machine rule for `make test`, DockerHub images only, no `.env` needed), the API contract,
  conventions, and a definition of done.
- The work went in phases, each started by a prompt. A hook saved every prompt as I sent it, in
  [`docs/prompt-log.md`](docs/prompt-log.md). Phase 0 was a walking skeleton: a fresh clone passing
  `make test` with one trivial test, before any features.
- Every phase after that started in plan mode. I read each plan before any code was written, and
  corrected it where needed.
- Claude Code had to paste real command output before calling anything done, test each new check by
  breaking the code on purpose, commit in small steps, and never push.
- At the end of each phase it wrote what it did, what it got wrong, and what was left unverified to
  [`docs/ai-log.md`](docs/ai-log.md).

**How the prompts were refined.** Mostly by correcting plans before implementation:

| Phase | The AI's plan or question | What I decided, and why |
|---|---|---|
| 0 | No linter for now: the template's `oxlint` isn't on the approved list | Approve ESLint, and move back to TypeScript 5.x if `typescript-eslint` needs it (it did: 5.9) |
| 1 | Leave the redundant single-column indexes for Phase 4 | Remove them at once: the composite indexes already cover them |
| 2 | A short delay before saving a status picked in a native `<select>` | A menu (Radix) that saves only when an item is chosen: a delay would only hide stray keypresses |
| 4 | Throwaway measurement scripts | Keep them in `perf/` with their own guide and Compose project, so the numbers can be reproduced |
| 5a | Names sort by byte value ("Zebra" before "apple"): leave it, or migrate? | The migration to a language-aware collation |
| 5b | Search plus a trigram index, `status_changed_at`, multi-status filters and a ⋯ menu | Search, create, toasts and the delete dialog only; the rest is listed in "Left out on purpose" |
| 5b | An expanding search icon and a + button in the header | An always-visible search bar, and "New job" in the toolbar opening a row |
| 6 | A prioritized review: 4 must-fix, 17 should-fix and 27 nice-to-have items | Fix every must and should item, including frontend unit tests and new scroll figures, plus one nice-to-have: a startup time limit for `make test` |

**What the AI got wrong, and how it was caught** (more in each phase of `docs/ai-log.md`):

| What went wrong | How it was caught | Fix |
|---|---|---|
| A DELETE skipped the service layer's lock; overlapping a status change, it failed with a 500 | The Phase 6 review; a test reproduced it first | Deletes go through `services.delete_job`, which locks the job |
| nginx forwarded the browser's `Host`, so the app broke when opened by IP address or hostname | The Phase 6 review; checked with three host names | nginx no longer forwards it |
| Enter on the search panel's Retry did nothing | The Phase 6 review | The key no longer reaches the search's own Enter handling; an E2E test presses it |
| A test pressed Ctrl K before the page's key listener existed, which could fail on a slow machine | The Phase 6 review | The test waits for the list first |
| A test passed only because other tests had made the page tall | Running it alone on an empty database | It clicks by window position |
| A mutation script restored files with `git checkout`, wiping uncommitted work | Builds started failing; `git status` showed why | Files are restored from copies |
| Two mutation runs reported on the previous build, because a failed build kept the old one running | One result repeated the previous run's exactly | Scripts stop when a build fails |
| Going back on a phone landed on the wrong jobs, because rows there are taller than estimated | Its own check at 375 px | The list remembers its row heights |
| Scrolling on a phone opened status menus (Radix opens on touch start) | A simulated touch drag | Menus open on tap |
| A performance column called "first run" had already been cached, and one search figure came from a simplified query | Its own rechecks, and a review before finishing the phase | Measured again; the README has the real numbers |
| A commit took staged files from another change | `git log --stat` | The two unpushed commits were rebuilt |

**What I learned, and how I worked with it.** I think just about anyone can write a prompt, but
prompting efficiently and effectively takes some more effort and definitely a bit of practice.
Through my work before and during this project, I found that time spent making a prompt good up
front paid for itself many times over. A clear, specific prompt with the constraints written
down, a definition of done and a request to plan first produced work I could trust, while a
vague prompt produced work I had to correct. Reading the AI's plan before letting it write code
is just as important as the prompt itself, because that is where I caught most of the
misunderstandings while they were still cheap to fix. I also learned to ask for evidence rather
than assurances, such as real test output, so I wasn't relying on the AI's word that something
worked. Throughout, I reviewed each plan against the brief, tried the app myself after each
phase, and asked Claude to explain the parts I didn't fully understand. The AI wrote nearly all
of the code, but the scope, the trade-offs and the final call on each design were mine.
