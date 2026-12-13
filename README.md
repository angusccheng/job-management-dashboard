# Job Management Dashboard

A small full-stack app for viewing, creating, updating and deleting computational jobs.
Django + DRF + PostgreSQL backend, React + TypeScript (Vite) frontend, Playwright E2E tests,
all orchestrated with Docker Compose.

> **Status:** work in progress. Sections marked TODO are completed at the end.

## Requirements

Only `make`, `docker` and `docker compose` v2 (plus `bash`). Nothing else is installed on the host.

## Quick start

```bash
make test    # build everything, start a fresh isolated stack, run the E2E tests, tear down
make up      # run the app at http://localhost:3000
make stop    # stop containers (data kept)
make clean   # remove containers, volumes, networks and built images
```

| Command | What it does |
|---|---|
| `make build` | Builds the backend, frontend and e2e images |
| `make up` | Starts db + backend + frontend and waits until all are healthy |
| `make test` | Runs the Playwright E2E suite against a **fresh, isolated** stack (project `jobdash-test`, port 3100). Exits non-zero on failure. `KEEP_STACK=1 make test` leaves it running for debugging. |
| `make stop` | Stops running containers |
| `make clean` | Removes containers, volumes, networks and locally built images for all stacks |
| `make test-backend` | Django unit tests inside Docker against Postgres |
| `make logs` / `make ps` | Follow logs / show status |
| `make help` | Lists all commands |

## Architecture

```
Browser ──► frontend (nginx) ── /      → React build
                             └─ /api/* → backend (gunicorn + Django/DRF) ──► PostgreSQL
```

TODO: short description of the backend layers (models → services → serializers/views) and the
frontend layers (api client → query hooks → components).

## API

TODO: endpoint table (see CLAUDE.md §7).

## Testing

TODO: what the E2E suite covers, backend unit tests, how to run each.

## Performance considerations

The list is designed to stay fast with millions of jobs. I measured it with 1,000,000 jobs and 2.5
million status entries. The scripts and instructions are in [`perf/`](perf/README.md).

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
- **Search asks for little.** The header's search waits for three letters and a 200 ms pause in typing, then
  asks for the 10 newest matches. Its results are never reused from an earlier search, because statuses change.
- **The first download is split.** React and the router are a file of their own (318 kB, 100 kB gzipped), which
  browsers can keep across releases, and the app is another (254 kB, 80 kB gzipped). The job page and the 404
  page load when first needed, and the list fetches the job page while the browser is idle. Every file is under
  Vite's 500 kB warning, with the limit unchanged. Before this, one file held everything: 516 kB (164 kB
  gzipped) before this round, and 558 kB (175 kB) once toasts, the dialog and the header's create were added,
  before search. All the files together are now about 577 kB, so the split moves code rather than removing
  it. The two lazy pages are only 4.5 kB.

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

**Scrolling** through 5,000 jobs in Chromium: at most 29 rows in the DOM, no visible loading, and a longest
frame of 50 ms. Memory grew from 4.3 to 7.2 MB. Changing a status with all 5,000 loaded sent one request.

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

TODO

### Left out on purpose

These were planned with the header search, and set aside so that this round needed no migration and no
API change:

- **A trigram index for search** (numbers above): needs a migration and a Postgres extension, and search is
  fast enough on small data without it.
- **A `status_changed_at` field,** for "Running for 2h" in the list: needs a migration and a backfill from
  the history, and it would be one more copy of the history to keep in sync. The job's page already shows
  this from the history.
- **Choosing several statuses at once in the filter:** changes the API, and each combination of statuses
  needs its query plans measured, as the single-status filter was.

## Time spent

TODO: about X hours (breakdown).

## AI usage and prompt engineering

TODO: write this in your own words, based on [`docs/ai-log.md`](docs/ai-log.md) and the
raw prompts in [`docs/prompt-log.md`](docs/prompt-log.md). Cover: tools and model, the overall
approach, how prompts were refined and why, what the AI got wrong and how it was caught and
fixed, and what you verified yourself.
