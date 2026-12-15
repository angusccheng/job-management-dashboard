# AI usage log

The detailed record behind the README's "AI usage and prompt engineering" section. It's long on
purpose: after each phase, Claude Code wrote what it did, the real command output, what went wrong
and how it was fixed, and what was left unverified. My own notes close each phase.

**A note on voice:** the phase sections were written by Claude Code and addressed to me, so in them
"I" is Claude Code and "you" is me, the author. The headings and "My notes" are mine.

**For a summary, read the README's AI section instead.** The prompts I actually sent are in
[`prompt-log.md`](./prompt-log.md), recorded automatically by a hook.

## Setup

- **Tools:** Claude (chat) for reading the brief, planning and producing the starter kit
  (CLAUDE.md, Makefile, Compose, Dockerfiles). Claude Code for implementation.
- **Model:** Claude Opus 5.5, in Claude Code (mostly High or Extra effort) and in Claude chat
  (Medium effort) for planning, design mockups and reviewing plans.
- **Approach:** a written brief (`CLAUDE.md`) with hard constraints, an API contract and a
  definition of done. Phased prompts (from a playbook, deleted on 14 Dec; the prompts as sent are
  in [`prompt-log.md`](./prompt-log.md)), plan mode before each phase, small commits, and
  verification with `make test` after every phase.
- **Why this approach:** the evaluator's first step is `make test` on a clean machine, and if it
  fails they stop. So I wrote that constraint down before anything else, built a walking skeleton
  that passed `make test` before any features, and worked in phases so I could review each plan
  before any code was written.

## Decisions I made (not the AI)

| Decision | Alternatives considered | Why |
|---|---|---|
| Denormalized `Job.current_status`, kept in sync by a service layer | Subquery annotation on the latest JobStatus | Index-friendly list/filter at millions of rows; history still in JobStatus |
| Cursor pagination | Offset/limit with page numbers | No `COUNT(*)`, constant cost on deep pages, stable during inserts |
| Playwright on `node:22-bookworm` | `mcr.microsoft.com/playwright` image | Evaluator only guarantees DockerHub |
| Same-origin nginx proxy for `/api` | CORS between two origins | Simpler, no CORS config, matches production setups |
| ESLint, with TypeScript 5.9 (Phase 0) | TypeScript 7 with no linter | `typescript-eslint` didn't support TypeScript 7 yet |
| Remove the redundant single-column indexes at once (Phase 1) | Leave them until Phase 4 | The composite indexes already lead with those columns |
| A Radix status menu that saves only on a choice (Phase 2) | A delay before saving from a native `<select>` | A stray key on a closed select saved a status; a delay would only hide it |
| Commit the measurement scripts in `perf/`, with their own Compose project (Phase 4) | Throwaway scripts | Reproducible numbers; your main data can't be touched |
| A language-aware collation for names (Phase 5a) | Byte order ("Zebra" before "apple") | "Name A–Z" should sort the way people expect; "Zebra" before "apple" looks broken |
| Pending and Running say "for … so far"; finished jobs say when (Phase 5a) | "for … so far" for every current status | "for 3 days so far" sounds as if a finished job is still going; "Completed · 3d ago" reads naturally |
| Search, create, toasts and the delete dialog only (Phase 5b) | Also a trigram index, `status_changed_at`, multi-status filters, a ⋯ menu | Kept to what needed no migration or API change; the rest is in the README's "Left out on purpose" |
| An always-visible search bar, and "New job" opening a row under the toolbar (Phase 5b follow-up) | An expanding search icon and a + in the header | After trying it, the expanding icons felt jumpy and hid search; a visible bar is easier to find, and Create belongs next to the list it adds to |
| Links in the text color; blue only as a small accent | Blue links | Keeps the calm look; blue stays a small accent for status and focus |
| Fix all must and should review items, plus one nice-to-have: a startup time limit (Phase 6) | Also fix the other 26 nice-to-haves | Everything that protected `make test` or fixed a real bug was worth doing; the rest was minor polish, not worth the time and risk |

## Prompt refinements, and what the AI got wrong

Both are drafted in the README's "AI usage and prompt engineering" section, from the phase sections
below and `prompt-log.md`. Each phase's "Errors, redos and corrections" has the full list.

---

## Phase log

## Phase 0: Walking skeleton (2026-12-11, Claude Code, unattended)

**Goal:** a fresh clone passes `make test` end-to-end with one trivial test before any features exist.

### What was done

- **Backend** (`feat(backend)` commit): files written by hand. The host has Python 3.9 and
  Django 6.1 needs 3.12 or later, so `django-admin startproject` could not run on the host.
  - Project `config`, app `jobs`.
  - `settings.py` reads everything from env vars with safe defaults: `POSTGRES_*`,
    `DJANGO_SECRET_KEY`, `DJANGO_DEBUG` (off by default) and `DJANGO_ALLOWED_HOSTS`.
  - DRF renderer and parser are JSON only. Authentication is off (`AllowAny`, no auth
    classes). Logging goes to stdout. `USE_TZ = True`.
  - `GET /api/health/` runs `SELECT 1` and returns `{"status":"ok"}`, or 503
    `{"status":"unavailable"}` on `DatabaseError`.
  - Two `APITestCase` tests cover the ok and 503 paths; the 503 test mocks the cursor.
- **Frontend** (`feat(frontend)` commit):
  - Scaffolded with `npm create vite@latest -- --template react-ts --no-interactive` into a
    scratch directory, so the existing `Dockerfile`, `nginx.conf` and `.dockerignore` in
    `frontend/` could not be overwritten. The needed files were then copied in.
  - Demo assets, CSS and the favicon were dropped.
  - `strict`, `noUncheckedIndexedAccess` and `noImplicitOverride` were added to both
    `tsconfig.app.json` and `tsconfig.node.json`.
  - `build` = `tsc -b && vite build`. `vite.config.ts` proxies `/api` to `http://localhost:8000`.
  - `App.tsx` shows the `<h1>` plus a `role="status"` line: "API: checking", then "API: ok"
    or "API: unavailable". It uses plain `fetch` + `AbortController`; TanStack Query arrives
    in Phase 2.
- **E2E** (`test(e2e)` commit):
  - Its own npm package with `@playwright/test` pinned to exactly `1.66.0`.
  - `playwright.config.ts`: `BASE_URL` env (default `http://localhost:3000`), chromium only,
    `fullyParallel: false`, `workers: 1`, `retries: 0`, `forbidOnly` on CI, list + html
    reporters, `trace: "retain-on-failure"`.
  - One smoke test asserts the heading and `API: ok` with web-first assertions.
- **Lockfiles** were generated inside the target images, not on the host (host Node is 26,
  npm 11):
  - `docker run node:22-alpine npm install --package-lock-only` for the frontend.
  - `node:22-bookworm` for e2e.
  - The frontend lockfile has `linux-x64` gnu and musl entries for every native package
    (rolldown, lightningcss, the TypeScript 7 native binaries). `npm ci` on an x86_64 Linux
    evaluator should therefore find its binaries, even though this Mac is arm64.

### Verification (real output)

`make test-backend`:
```
Ran 2 tests in 0.002s
OK
```

`make test`, run 1 (cold e2e image with Chromium install, 53.5 s total):
```
==> Running Playwright E2E tests
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (100ms)
  1 passed (414ms)
==> All E2E tests passed
make test exit=0
```

`make test`, run 2 (from the committed state):
```
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (94ms)
  1 passed (377ms)
==> All E2E tests passed
make test exit=0
```
After both runs, `docker ps -a` and `docker volume ls` showed no `jobdash-test` leftovers.

**Fails loudly:** with the assertion temporarily changed to `"API: deliberately-wrong"` (not
committed, reverted straight after):
```
  ✘  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (5.1s)
    Expected: "API: deliberately-wrong"
    Received: "API: ok"
  1 failed
!! E2E tests failed. Recent service logs:
make test exit=2
```

`make up` → `curl` → `make stop` (and later `make clean`, `make build`: both exit 0):
```
  Job dashboard running at http://localhost:3000
GET /             -> 200, <title>Job Management Dashboard</title>
GET /api/health/  -> {"status":"ok"} 200
GET /jobs/123     -> 200 (SPA fallback)
make stop         -> exit 0
```

### x86_64 check (emulated, run after my review)

You asked for `make clean`, then `DOCKER_DEFAULT_PLATFORM=linux/amd64 make test`, on the arm64
Mac with emulation.

**Run 1 failed at startup. The cause was this host's image cache, not the app** (1 min 15 s,
`make test exit=2`). All three images built for `linux/amd64`: `npm ci` from both lockfiles,
`tsc -b && vite build`, and `playwright install --with-deps chromium`. The failure came when
the database started:
```
Container jobdash-test-db-1 Error response from daemon: image with reference postgres:17-alpine
was found but does not provide the specified platform (linux/amd64)
!! Stack failed to become healthy. Logs:
make test exit=2
```
- **Why:** `postgres:17-alpine` is only *run*, never used as a build base. Compose therefore
  doesn't pull it when a local copy exists, and the local copy (from `make pull` earlier) only
  had the arm64 variant.
- **Why the evaluator won't hit it:** on a real x86_64 machine, Docker pulls the native amd64
  variant. This only happens when emulating on a host that already has the arm64 image.
- **Fix:** `docker pull --platform linux/amd64 postgres:17-alpine`, a host-side test step.
  **The repo was not changed.**

**Run 2, after that pull, passed** (21 s; images from run 1's cache):
```
==> Running Playwright E2E tests
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (981ms)
  1 passed (2.0s)
==> All E2E tests passed
make test exit=0
```
`docker image inspect` reported `linux/amd64` for `jobdash-test-backend`, `jobdash-test-frontend`
and `jobdash-test-e2e`. No `jobdash-test` containers were left afterwards.

**What this does and doesn't prove:**
- It proves the lockfiles install on amd64. The arm64 → x64 native-binary question is
  settled: rolldown, lightningcss and the TypeScript 7 binaries all worked. It also proves
  the whole stack runs on amd64 images.
- It doesn't fully rule out differences between QEMU emulation and real x86_64 hardware.
  That gap is small for these images.

**Side note:** during run 1, a main-stack `make up` / `make stop` happened (containers
`jobdash-*-1` created 06:54:48 UTC). I didn't start it, and I assume it was you. It uses a
separate Compose project and port, so it didn't affect the test. I didn't run `make clean`
again, so as not to delete it.

### Decisions after my review

- **ESLint + `typescript-eslint`:** approved for Phase 2. If `typescript-eslint` doesn't
  support TypeScript 7 yet, drop to TypeScript 5.x and log why.
- **Keep** Vite 8, React 19.3 and TypeScript 7 for now, subject to the point above.
- **`docs/prompt-log.md`:** you'll review it yourself.

### Errors hit and how they were fixed

1. **`docker: command not found` in Claude Code's shell.** Docker Desktop was running, but its
   CLI (`/Applications/Docker.app/Contents/Resources/bin`) was not on the PATH of the
   non-interactive shell. Fix: each command prepended that directory to `PATH`. This is a
   quirk of this Mac's shell setup, not a repo problem, so the Makefile was **not** changed.
2. **create-vite 9.4 now ships `oxlint`, not ESLint.** `oxlint` is not on the approved list
   in CLAUDE.md §3, so it and its `lint` script were removed. **There is no lint script yet**
   (see "To double-check").
3. **TypeScript 7.0 (the new native compiler) came with the template.** I didn't trust a
   silent `tsc -b` blindly. A deliberate `noUncheckedIndexedAccess` violation in a throwaway
   container made `tsc -b` fail with TS2322, exit 1, so strict checking really is enforced.
4. **Noisy test output.** The first health view used `logger.exception`, which printed a full
   traceback during the 503 test. It was changed to a one-line `logger.warning`.
5. **Process slip.** That logging tweak went in after the last test run and was committed
   before re-running the tests. I caught this and re-ran `make test-backend` (passed).

### Changes to the provided Docker / Compose / Make files

**None.** Every provided file worked as delivered: Makefile, `docker-compose*.yml`, all three
Dockerfiles, `nginx.conf`, `entrypoint.sh` and `.dockerignore` files.

### Flagged for my review

- **Dependency versions** come from create-vite 9.4: Vite 8.4, React 19.3,
  `@vitejs/plugin-react` 6.3, TypeScript ~7.0.2. All are recent majors.
  TypeScript 7 is the new native compiler, so if anything breaks in Phase 2 (e.g. editor
  tooling, Vitest), pinning TypeScript 5.x is the fallback.
- **`@types/node` (^22.19) added to `e2e/`** so `process.env` type-checks in the editor, plus
  a strict `e2e/tsconfig.json`. It is types only; Playwright runs without it.
- **`django.contrib.auth` + `contenttypes` are installed** (migrate creates their tables)
  because DRF imports them, but DRF authentication is turned off. There are no user accounts.
- **`CONN_MAX_AGE=60` with `CONN_HEALTH_CHECKS`** for persistent DB connections in gunicorn.
- **Health returns `{"status":"unavailable"}` with the 503.** The contract only specifies the
  200 body.

### To double-check / left unverified

- **No lint script yet.** ESLint + `typescript-eslint` are now approved for Phase 2 (see
  "Decisions after your review").
- **`docs/prompt-log.md` is untracked and was deliberately not committed.** The hook says to
  review it for anything private first.
- **x86_64 is now tested under emulation.** `make test` passes with `linux/amd64` images; see
  "x86_64 check" above. It has not been run on real x86_64 hardware.
- `make clean` and `make build` were run after the log was first written:
  - `make clean` exited 0 and left no `jobdash` containers, volumes or images.
  - `make build` then exited 0 and rebuilt `jobdash-backend`, `jobdash-frontend` and
    `jobdash-e2e`.

### My notes

I ran this phase unattended overnight, then checked the app myself in the browser ("API: ok"). I chose
ESLint over the template's oxlint because it's what reviewers expect, and kept the new TypeScript and Vite
versions with TypeScript 5 as a fallback. I also asked for an emulated amd64 run, since the evaluator may
not use an Apple chip. Its first failure was a local image-cache quirk on my Mac, not a project bug.

## Phase 1: Backend models, services and API (2026-12-11, Claude Code, plan mode first)

**Goal:** the real backend from CLAUDE.md §6–§8:
- models and indexes;
- a service layer that keeps the denormalized `current_status` in sync;
- `/api/jobs/` CRUD with cursor pagination, a status filter and ordering;
- `seed_jobs`;
- APITestCase coverage.

### What was done

- **Models** (`jobs/models.py`, migration `0001_initial`, generated inside the container with a
  bind mount):
  - `StatusType`, `Job` and `JobStatus` as in §6.
  - Job indexes:
    - `job_created_id_idx (-created_at, -id)`
    - `job_status_created_id_idx (current_status, -created_at, -id)`
    - `job_name_id_idx (name, id)`
  - JobStatus index: `jobstatus_job_ts_id_idx (job, -timestamp, -id)`.
- **Services** (`jobs/services.py`):
  - `create_job` creates the Job and its PENDING row in one transaction.
  - `set_job_status`:
    1. `select_for_update()` re-reads the job **before** the status row is created, so the
       row's timestamp is taken after the lock.
    2. It creates the JobStatus row, even when the status is unchanged.
    3. It saves with `update_fields=["current_status", "updated_at"]`.
  - `update_job` handles PATCH: rename and/or status change in one locked transaction.
- **API:**
  - `JobViewSet` on a `SimpleRouter`, with `http_method_names` excluding PUT.
  - Input serializers (`JobCreateSerializer`, `JobUpdateSerializer`) are separate from the
    output `JobSerializer`.
  - `JobFilter` provides `status` (invalid value gives 400) and `search` (icontains).
- **Custom keyset pagination** (`jobs/pagination.py`):
  - The cursor holds `(ordering, field value, id, direction)` as base64url JSON.
  - Allowed orderings are `-created_at` (default), `created_at`, `name` and `-name`. `id` is
    always the tie-breaker, in the same direction as the field.
  - The filter is `field <= v AND (field < v OR id < i)`. The redundant `<=` bound gives
    Postgres an index condition.
  - Each page is one query fetching `page_size + 1` rows, with no COUNT.
  - Unknown ordering gives 400. A bad cursor, or one from another ordering, gives 404.
  - `page_size` defaults to 50 and is capped at 200.
- **`seed_jobs --count N [--batch-size] [--seed]`:**
  - Realistic names from 15 job kinds plus a number.
  - Weighted status paths that always start at PENDING, with strictly increasing timestamps
    over the last 90 days.
  - `current_status` and `updated_at` match the last entry.
  - `bulk_create` in one transaction per batch.
  - A context manager turns `auto_now_add`/`auto_now` off during the insert, then restores
    them.
- **Makefile:** `test-backend` now runs `makemigrations --check --dry-run` before the tests, so
  a model change without a migration fails the build. No target names changed.
- **Tests:** 51 in total (49 new). They live in `test_models.py`, `test_services.py`,
  `test_api.py` and `test_seed.py`, and cover every §8 bullet:
  - The invariant helper `assertCurrentStatusMatchesLatest` runs after create, PATCH, a
    same-status PATCH, a random sequence of 20 changes, a timestamp tie, and on all 200 seeded
    jobs.
  - Pagination walks `next` and then `previous` and asserts every id appears exactly once, in
    order. This includes 7 jobs sharing one `created_at` and 7 sharing one name, across pages.
  - `assertNumQueries(1)` holds for 5 and 50 jobs, on the first page and on a filtered cursor
    page.
  - Rollback of both services is tested with a mocked failure, and `FOR UPDATE` is checked
    with `CaptureQueriesContext`.

### Verification (real output)

`make test-backend` (the second run; see the errors below for the first):
```
No changes detected
...
Ran 51 tests in 0.340s
OK
```

`make test` (only the Phase 0 smoke test so far; it proves the migration applies and the stack
boots):
```
==> Running Playwright E2E tests
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (179ms)
  1 passed (525ms)
==> All E2E tests passed
make test exit=0
```

Manual check through nginx with `make up`. The commands were
`seed_jobs --count 1000 --batch-size 400`, then `wget` inside the frontend container:
```
Seeded 400/1000 jobs / Seeded 800/1000 jobs / Seeded 1000/1000 jobs
PAGE1: {"next":"/api/jobs/?cursor=eyJv...&page_size=2","previous":null,"results":[{"id":314,...},{"id":969,...}]}
PAGE2 (via that relative next): {"next":"/api/jobs/?cursor=...","previous":"/api/jobs/?cursor=...","results":[{"id":364,...},{"id":171,...}]}
?status=FAILED&ordering=name -> two FAILED jobs, "Climate Model Ensemble #07187", "#11779"
POST {"name":"  manual check  "} -> {"id":1001,"name":"manual check","current_status":"PENDING",...}
```
Afterwards I deleted those 1001 test jobs from the main stack's database, so Phase 2 starts
empty, and ran `make stop`. A later `docker ps` showed no running containers.

`make test`, run 2 (repeatability):
```
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (76ms)
  1 passed (344ms)
==> All E2E tests passed
make test exit=0
```

**Migration-drift check fails loudly.** I made a throwaway edit, `Job.name` `max_length`
255 → 300, with no migration (reverted with `git checkout` right after):
```
Migrations for 'jobs':
    ~ Alter field name on job
make: *** [test-backend] Error 1
make test-backend exit=2
```

### Errors, redos and corrections

1. **Wrong expectation in my own test.** The first `make test-backend` run failed with
   `AssertionError: 1 != 2` in the query-count test:
   - With 5 jobs only 3 are RUNNING, so the second page of 2 holds 1 row.
   - The `assertNumQueries(1)` checks themselves passed.
   - Fix: the test now computes the expected size. The code didn't change.
2. **The plan said the timestamp-tie test would freeze `timezone.now`. That can't work.**
   `JobStatus.timestamp`'s default holds a reference to the original `timezone.now` function,
   and Django caches the default callable. The test instead forces identical timestamps with
   `.update()`, then asserts the highest id wins. That's the same property, tested
   differently.
3. **I wrote `serializers.ModelSerializer[Job]` and then removed it before running.** I wasn't
   sure DRF classes support generic subscripting at runtime. It never ran, so it's unknown
   whether it would have failed.
4. **The plan said `DefaultRouter`; I used `SimpleRouter`.** DefaultRouter adds an API root
   view at `/api/` that nothing needs.
5. **Redundant indexes (your correction).** My plan first deferred the redundant single-column
   indexes to Phase 4. You had me remove them now. You also caught a leftover in the plan text
   that still said `db_index` on `created_at`/`current_status`; the model was already right.

### Flagged for my review

- **This corrects CLAUDE.md §6.**
  - `Job.created_at` and `Job.current_status` have **no** `db_index=True`.
  - `JobStatus.job` has `db_index=False`.
  - The composite indexes already lead with those columns, so separate indexes would only
    slow writes. The FK constraint is kept.
  - CLAUDE.md §6 still shows `db_index=True`, so you may want to update it.
- **Extra index `(name, id)`, which is not in §6.** You approved it in plan mode. It supports
  `ordering=name`/`-name`.
- **Custom keyset pagination instead of DRF `CursorPagination`.** You approved this in plan
  mode. DRF positions the cursor on the first field only and skips ties with an offset
  capped at 1000, which breaks name ordering when many names repeat.
- **`next`/`previous` are relative URLs** (`/api/jobs/?cursor=…`):
  - nginx sends `Host $host`, which has no port, so `build_absolute_uri()` would have produced
    `http://localhost/api/...` (wrong port).
  - DRF's `replace_query_param` re-sorts the query params in these links. That's harmless.
- **`previous` uses the same approximation as DRF.** It is present on any page reached through
  a forward cursor.
- **PATCH accepts `name` and/or `status_type`.** An empty body gives
  400 `{"non_field_errors": [...]}`. A rename bumps `updated_at` but adds no status row.
- **Error codes:**
  - Invalid `status` filter → 400 (django-filter's default).
  - Invalid `ordering` → 400.
  - Invalid cursor → 404 (DRF's convention).
  - An unusable `page_size` falls back to 50 (DRF's leniency).
- **`seed_jobs` writes directly with `bulk_create`**, bypassing the services for speed. Its
  test checks it keeps the same invariant.
- **On create, `updated_at` is a few microseconds after `created_at`** (`auto_now_add` and
  `auto_now` each call `now()`). That's cosmetic.

### Left unverified

- **No EXPLAIN yet.** The index-friendly keyset form is designed for the indexes but hasn't
  been measured. That is Phase 4, at 1M rows.
- **Row locking hasn't been exercised with real concurrent transactions.** The test only
  asserts that `FOR UPDATE` is issued. Django `TestCase` runs inside one transaction, so a
  true race test would need `TransactionTestCase` and threads.
- **`seed_jobs` has only been run at 1,000 (manual) and 200 (test) rows,** not 1M.
- **E2E still covers only the smoke test.** The job flows are Phase 3.
- **`docs/prompt-log.md` has hook-appended changes that I left uncommitted** for your review.

### My notes

Claude's plan showed that DRF's built-in cursor pagination breaks when many jobs share a name, so I chose a
custom keyset pager on (name, id). It also spotted a missing index for sorting by name, which I approved. I
noticed my own spec had redundant single-column indexes and had them removed before any code was written.
I asked how paging behaves when jobs are added or deleted, which is where keyset pagination beats OFFSET.

## Phase 2: Frontend (2026-12-12, Claude Code, plan mode first)

This section covers two rounds. The first built the page. The second is the redesign you asked for
after seeing it: "Round 2" below. Where round 2 replaced something, the older text says so.

**Goal:** replace the Phase 0 health page with the real dashboard: list, create, change status and
delete, with error handling, virtualization and infinite scroll. Filter and sort UI is Phase 5.

### My choices

- **Design direction:** a mix of GitHub Actions' workflow-runs list and Vercel's deployments list.
  Light theme, neutral grays, one accent color, white space, no heavy borders, compact rows. You
  also set the icon and color for each status, the inline create form, and relative times with the
  full timestamp on hover.
- **Icons: `lucide-react`.** Your pick. It's now in the approved list in CLAUDE.md §3.
- **Phase 5 compatibility** (your addition when approving the plan): the list query key includes
  the filter and ordering, and the cache helpers stay easy to extend. In Phase 5, a list with a
  filter or non-default ordering will be invalidated instead of edited in place.

### What was done

- **Tooling:**
  - `npm run lint` runs ESLint with type-aware `typescript-eslint` rules and the React hooks rules,
    and allows zero warnings.
  - **TypeScript went from 7.0 to `~5.9.3`.** `typescript-eslint` 8.75 needs
    `typescript >=4.8.4 <6.1.0`, and its canary has the same range.
  - The lockfile was regenerated in `node:22-alpine` and still has the linux-x64 gnu and musl
    binaries.
- **API client:** `request<T>()` turns HTTP errors, DRF field errors, non-JSON error pages and
  network failures into `ApiError`.
- **Infinite scroll:** `useInfiniteQuery` fetches the relative `next` URL exactly as given.
  `useWindowVirtualizer` renders only the rows near the viewport.
- **Cache edits:** the key is `["jobs","list",{status,ordering}]`. Every edit goes through
  `updateJobLists` in `hooks/jobsCache.ts`, which is where the Phase 5 branch belongs. Mutations
  edit the cache in place, because invalidating an infinite list refetches every loaded page.
- **Optimistic status change:** the new status shows at once. On failure only that row is rolled
  back, and the message appears on the row.
- **Status pill:** a native `<select>` lies over the `StatusBadge`, so the pill is the control.
  _(Replaced in round 2.)_
- **Delete:** "Delete", then "Confirm?" and "Cancel". _(Restyled in round 2, same rules.)_ Cancel takes the spot where Delete was, so a
  double-click can't delete a job.
- **Accessibility:** labelled controls, managed focus, one live region, a spinner that stops under
  `prefers-reduced-motion`, and color contrast that I calculated (WCAG AA).
- **Smoke test:** it looked for "API: ok", which no longer exists. It now checks the heading, the
  job-name input, and that the list or the empty state appears. Phase 3 replaces it.

### Verification (real output)

`npm run build` and `npm run lint`, in `node:22-alpine`:
```
✓ 2300 modules transformed.
dist/assets/index-BaBU1wKV.css    8.85 kB │ gzip:  2.46 kB
dist/assets/index-vAKzWAgp.js   314.18 kB │ gzip: 97.59 kB
build exit=0
> eslint . --max-warnings 0
lint exit=0
```
Lint does fail when it should. A deliberate `any`, a `!` and a conditional hook were each reported
as errors (then removed).

`make test`, twice, on the committed code:
```
run 1: make test exit=0
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (85ms)
run 2: make test exit=0
  ✓  1 [chromium] › tests/smoke.spec.ts:3:1 › dashboard loads and reaches the API (95ms)
```

Browser checks against `make up` with 500 seeded jobs, using throwaway Playwright scripts that are
**not committed**. The final versions all passed:
- **Scrolling:** all 500 jobs appeared exactly once, in 10 requests. At most 32 rows were in the DOM
  at 1280px and 26 at 375px.
- **Optimistic update:** the pill changed before the server answered. A 500 rolled it back without
  touching another row that had changed meanwhile.
- **Errors:** first load, next page, create (400, 503, offline), status change and delete. The
  first-load error appeared after about 0.8 s.
- **Form:** empty, whitespace-only and 256-character names showed an error and sent no request.
- **Keyboard only:** create, change status and delete.
- **Layout:** no sideways scrolling or overlapping controls at 1280, 700, 375 and 320px.

Afterwards I deleted all 503 rows (the database was empty before I started) and ran `make stop`.

### Errors, redos and corrections

1. **Delete confirm covered the time at 375px.** The automated checks passed; I only saw it in the
   screenshot. Fix: the time is hidden during the confirm step, and at 320px the buttons get their
   own line. I then added a check for overlapping controls.
2. **Confirm buttons were about 5px wider than their column at 1280px.** Also found in a screenshot.
   Fix: a wider column.
3. **My first proof of the race fix was weak.** A next-page load that is already in flight can undo
   a status change, so list fetches are cancelled before every cache edit. I removed the cancel to
   prove the test catches it. The test failed, but at a step that only exists because of the cancel.
   A sharper test checks just the final status: without the cancel a saved "Running" turned back
   into "Pending", and with it the status held.
4. **One keyboard check failed because of my script, not the app:** an extra Enter opened the
   select's popup in Linux Chromium. I corrected the script and it passed.
5. **Rows at 375px were taller than "compact" should be.** I reduced the padding.

### Flagged for my review

- **Failed reads retry once, after 500 ms, and 4xx never.** TanStack's default of 3 retries would
  delay the error by about 7 s, longer than Playwright's 5 s timeout in Phase 3.
- **No refetch when the tab regains focus.** It would reload every loaded page. The cost is that
  changes made elsewhere only show after a reload.
- **A 404 on delete counts as success,** because the job is already gone.
- **Success responses aren't validated at runtime.** They're trusted to match the contract, since
  no validation library is approved.

### Known limits

- ~~**Keyboard on a closed select:** in Linux Chromium, typing a letter saved a status and added a
  history row.~~ Fixed in round 2 by replacing the select.
- **A row's error can overlap the next row for one frame** while the virtualizer re-measures it
  (measured frame by frame).
- **Keyboard focus should be lost if the focused row is scrolled far out of view,** because
  virtualization removes it from the DOM (not tested).

### Left unverified

- **Only Chromium was tested.** No Safari, Firefox, real phone or screen reader.
- **Only 500 rows.** Smoothness at 1,000,000 is Phase 4.
- **No committed tests for these behaviors yet.** Phase 3 adds E2E tests, Phase 5 component tests.
- **`docs/prompt-log.md`** has new lines from the hook, left uncommitted for you.

### Round 2: my design decisions

1. **Status menu instead of the native `<select>`,** built on `@radix-ui/react-dropdown-menu`.
   - This is your fix for the stray-keypress problem. I had suggested a short delay before saving.
     Your fix is better: a delay would only hide the problem and make tests wait.
   - **No delay code was removed, because none was ever written.** A status is saved only when a
     menu item is chosen.
   - **React support, checked first:** version 2.2.4 lists `react ^16.8 || ^17 || ^18 || ^19` as a
     peer dependency, and we run 19.3.1. So there was no need to build the menu by hand.
2. **Geist font, self-hosted** with `@fontsource-variable/geist`. No font CDN, so it works offline
   and looks the same in the test container as on a Mac. I did **not** use Geist Mono: it's a
   separate package, and Geist's own equal-width digits already line the times up.
3. **Icon buttons** with tooltips: Plus to create, Trash to delete. A chip icon sits by the title.
4. **Inline delete confirm:** the row turns soft red with "Delete this job?", a check and an X. The X
   sits where the trash was, so a double-click still can't delete.
5. **Quick feedback (130 ms):** hover tints and a slight shrink on press. All motion is off under
   `prefers-reduced-motion`, now through one global rule.
6. **Larger on desktop:** base text 14 → 15px, small text 13 → 14px, title 16 → 18px, buttons and
   input 36 → 40px, rows 56 → 64px. Phone text sizes are unchanged.

**For the Phase 3 tests: how to wait for a save.** The pill shows the new status before the server
has answered, so its text alone doesn't prove a save. The status button has `aria-busy="true"` until
the answer arrives. Wait for the new text, then for `aria-busy="false"`, then check the text again,
because a failed save rolls it back:
```ts
const status = page.getByRole("button", { name: `Status for ${name}`, exact: true });
await status.click();
await page.getByRole("menuitemradio", { name: "Running", exact: true }).click();
await expect(status).toHaveText("Running");
await expect(status).toHaveAttribute("aria-busy", "false");
await expect(status).toHaveText("Running");
```
When driving the menu by keyboard, check which item has focus between key presses. Radix moves focus
on a timer, so presses 2–3 ms apart can be lost. At 20 ms apart none were.

Look for "Cancel" inside the job's row, not on the whole page. Two rows can be in the confirm state at
once, and then the page has two "Cancel" buttons.

### Round 2: what I got wrong, and how it was caught

1. **Scrolling on a phone opened menus.** Radix opens on touch start, so dragging the list from a
   pill opened its menu. I suspected it and a simulated touch drag confirmed it. The menu now opens
   on tap.
2. **My first fix for that was broken:** tapping an open pill closed the menu and opened it again.
   The new touch test caught it.
3. **My fade-out kept two menus in the page for 100 ms.** Opening a second menu straight after the
   first made "Running" match twice, which would have made Phase 3 flaky. I removed the fade-out.
4. **Mouse users saw the keyboard focus ring** on menu items and on the pill after a choice. I only
   saw it in the screenshots, and my first CSS fix made it worse. The browser can't tell that a
   script moved focus because of a mouse, so `utils/pointerInput.ts` now records the last input type.
5. **The row lost its tint while its menu was open,** so it wasn't clear which job the menu was for.
   Also from a screenshot.
6. **Three failures came from my scripts, not the app:** they expected an empty database (it had
   your four jobs), expected focus to start on the current status (the pattern says the first item),
   and pressed Space during type-ahead (Radix treats it as search text).

### Round 2: verification (real output)

```
dist/assets/geist-latin-wght-normal-BgDaEnEv.woff2   29.40 kB
dist/assets/index-CygGt2qu.css                       12.72 kB │ gzip:   3.48 kB
dist/assets/index-DlTRVBOP.js                       404.76 kB │ gzip: 128.14 kB
> eslint . --max-warnings 0          (no output after this line: clean)

make test run 1: exit 0     1 passed
make test run 2: exit 0     1 passed
```
Throwaway browser checks with 500 seeded jobs (not committed): **41 passed**. They repeat the round 1
checks and add:
- **Menu by keyboard:** opens with Enter, Space or the down arrow. Arrows, End, type-ahead, Enter and
  Escape all work. A stray letter on the closed pill does nothing.
- **Scrolling away:** the menu closes when its row leaves the window, and when a jump removes the row
  from the page. The page doesn't scroll back, and nothing is left behind.
- **Save signal:** with a 400 ms delay, all five statuses showed `aria-busy="true"` while saving, and
  each one was still there after a reload.
- **Delete:** double-clicking, or holding Enter down, doesn't delete.
- **Others:** touch, reduced motion, focus ring, font loaded from our own server, contrast (WCAG AA).

For cleanup I deleted every job with an id above 1541, the last of your four (`ap`, `da`, `dsa`,
`da`). The backend log shows your browser's last write was before I started, so those rows were all
mine, and your four are unchanged. Your app was already running, so I left it up with the new build.

### Round 2: flagged for my review

- **Choosing the current status does nothing:** no request and no history row. The API would record
  one. Easy to change if you want re-confirming a status to count.
- **The JavaScript grew by about 30 kB gzipped** (97.6 → 128.1 kB), mostly from Radix. That's the
  price of a tested, accessible menu.
- **Tooltips are plain CSS,** because only the dropdown package was approved. They don't appear on
  touch screens.
- **CLAUDE.md §4 and §9 and the prompt playbook (deleted on 14 Dec) now match this design** (you
  approved this afterwards). §9 also lists the accessible names and the `aria-busy` save signal for
  Phase 3. The Phase 2 prompt keeps its original wording, with a note under it, because it has
  already been used.

### My notes

I chose the design direction: GitHub Actions' runs list combined with Vercel's deployments list. The first
screenshots looked poor because the Linux test browser falls back to a plain font, so I chose to self-host
Geist and use Lucide icons. I replaced the native status dropdown with a Radix menu, which removed the
stray-keypress bug at its source instead of hiding it with a save delay.

## Phase 3: E2E tests (2026-12-12, Claude Code, plan mode first)

**Goal:** replace the smoke test with real tests of the five flows in CLAUDE.md §10. They must not be
flaky, and they must fail when the app is broken.

### What was done

- `e2e/tests/jobs.spec.ts` has 8 tests. `e2e/tests/helpers.ts` has the shared helpers. The smoke test
  is gone, and its heading check is now in the create test.
- **No app code changed.** The config, Dockerfile and Makefile didn't either. The one new dependency is
  `typescript` in `e2e/`, added after your review (see below).
- Only the create and validation tests use the form. The others set up their jobs through the API, so a
  broken form doesn't fail every test.

Some checks could pass without proving anything. These are the ones I designed around:

| Check | How it could pass wrongly | What the test does |
|---|---|---|
| New job is at the top | It's the only job | Creates an older job first, and checks both positions |
| Status was saved | The pill changes before the server answers | Waits for `aria-busy="false"`, then reloads |
| Job stays deleted | No rows are shown while the list loads | Waits for another job's row first |
| Invalid name sends nothing | The request could be sent a moment later, or the recorder could be broken | Creates a valid job next, and expects exactly that one POST |
| Failed status rolls back | It's "Pending" before the change as well | Holds the 500 until "Running" has been seen |

### Verification (real output)

The suite 5 times in a row, in the e2e container (`npx playwright test --repeat-each=5`):
```
Running 40 tests using 1 worker
  40 passed (15.1s)
```

`make test`, twice:
```
make test run 1 exit=0     8 passed (2.9s)
make test run 2 exit=0     8 passed (2.9s)
```
No `jobdash-test` containers or volumes were left afterwards.

**Break 1, the one I asked for:** `create_job` starts jobs as RUNNING.
```
  ✘  1 adds it to the top of the list as Pending
  ✘  4 shows the new status and keeps it after a reload
  ✘  5 rolls back and shows an error on the row when the server fails
    Expected: "Pending"
    Received: "Running"
  3 failed
  5 passed (18.2s)
make test exit=2
```

**Break 2, my addition.** Break 1 says nothing about the other five tests. Tests 4 and 5 also stopped at
their first check, before the reload and the rollback. So I broke six things at once, and each test
failed at the check meant to catch its break:

| Temporary break | Test | Failed at |
|---|---|---|
| An invalid name shows its error but is sent anyway | 2, 3 | The list of recorded POSTs |
| The API answers with the new status but doesn't save it | 4 | "Running" after the reload |
| A failed status change isn't rolled back | 5 | "Pending" after the error |
| Delete never calls the server | 6 | The row being gone after the reload |
| Cancel deletes the job | 7 | The trash button being back |
| Retry does nothing | 8 | The job's row after Retry |

```
  7 failed
  1 passed (29.9s)
make test exit=2
```

Both breaks were reverted with `git checkout`. The app and tests then matched the commit, and
`make test` passed again (exit 0, 8 passed).

### Errors, redos and corrections

1. **My first "5 times in a row" command ran nothing.** I had put the Docker command in a shell
   variable, which zsh doesn't split into words. It failed with exit 127 and 0 tests. The type
   check in the same command didn't run either. I only counted the rerun of both.
2. **The plan's second break was too narrow.** It covered tests 2, 3, 6, 7 and 8 only. Break 1's output
   showed that the reload and rollback checks in tests 4 and 5 hadn't been exercised, so I added breaks
   for those.

No test needed fixing: all 8 passed on their first run.

### Flagged for my review

- **Type checking the tests is a separate step.** Playwright runs TypeScript without checking it. I
  first checked with a one-off `npx -p typescript@5.9 tsc --noEmit` in the container (exit 0). You then
  approved `typescript` `~5.9.3` (the frontend's version range) as a dev dependency, with an
  `npm run typecheck` script.
  - It passes on the real code, and fails with TS2322 (exit 2) on a deliberate type error.
  - `make test` passed twice with the new lockfile (8 passed, exit 0).
  - `make test` doesn't run the type check, so a type error alone won't fail it.
- **`e2e/` has no lint either.** A missing `await` before an `expect` can make a test pass wrongly. I
  searched for that by hand and found none.

### Left unverified

- **Not covered by E2E:** names over 255 characters, failed create and delete requests, a failed next
  page, infinite scroll, and using the menu by keyboard or touch. Phase 2 checked these with scripts
  that aren't committed.
- **The Cancel test's "no DELETE sent" check was never seen to fail.** Break 2 made the test fail one
  step earlier. The check that the job is still there after a reload covers the same behavior.
- **Chromium only,** as §10 says.
- **Not rerun on amd64.** The Phase 0 emulation check only covered the smoke test.
- **`docs/prompt-log.md`** has new lines from the hook, left uncommitted for you.

### My notes

I asked Claude to explain how the tests wait, especially the text / `aria-busy` / text check, so I could
explain it myself. The mutation checks, breaking each feature on purpose and watching its test fail, gave
me confidence the tests catch real bugs. I approved adding TypeScript to `e2e/` so its type check can be
repeated.

## Phase 4: Performance with 1,000,000 jobs (2026-12-12, Claude Code, plan mode first)

**Goal:** measure the design at 1,000,000 jobs, and replace the README's performance TODO with real numbers.

### My choices

- **Commit the measurement scripts.** I had planned to keep them throwaway. You asked for a `perf/` folder
  with its own guide, so the numbers can be reproduced. No Makefile targets, and `make test` doesn't run them.
- **A separate Compose project** (`jobdash-perf`), so your main data couldn't be touched.
- **Ask before changing app code or adding migrations.** None were changed. The one case I had to ask about, you chose to leave.

### What was done

- `perf/explain.py` sends each URL through the real view, captures the SQL and explains that. No query was
  written by hand. Deep cursors are built with the app's own code.
- `perf/http_bench.py` times requests through nginx. `perf/scroll.spec.ts` scrolls through 5,000 jobs.
- README: the "Performance considerations" section.
- **No app code, migrations, Makefile or dependencies changed.**

I set the limits for "slow" before measuring: p95 over 100 ms for lists (except search) or writes, over
about 10,000 rows read or a sort, or scrolling that gets stuck. With the seeded data, nothing crossed them.
**One extra test did:** with a status made much rarer, status + name ordering sorted its matches. See
"Decisions for you to review".

### Verification (real output)

The final numbers come from a run that started with an empty database and used only the commands in
`perf/README.md`. Seeding took 52.8 s, for 1,000,000 jobs and 2,509,546 status rows.

| Table or index | Size |
|---|---|
| `jobs_job` / `jobs_jobstatus` | 92 MB / 149 MB |
| `job_created_id_idx` | 39 MB |
| `job_status_created_id_idx` | 57 MB |
| `job_name_id_idx` | 71 MB |
| `jobstatus_job_ts_id_idx` | 97 MB |
| Primary keys (jobs / statuses) | 21 MB / 54 MB |

`python -m perf.explain` (database time only):
```
query                                          median ms    max ms   rows read   buffers  access
default, first page                                 0.02      0.07          51        54  job_created_id_idx
default, row 500,000                                0.02      0.07          52        55  job_created_id_idx
status=FAILED, first page                           0.02      0.07          51        54  job_status_created_id_idx
status=FAILED, row 60,000                           0.03      0.07          52        55  job_status_created_id_idx
ordering=name, first page                           0.03      0.07          51        54  job_name_id_idx
ordering=name, row 500,000                          0.03      0.09          52        56  job_name_id_idx
ordering=-name, first page                          0.02      0.09          51        54  job_name_id_idx
ordering=-name, row 500,000                         0.02      0.08          52        55  job_name_id_idx
FAILED + ordering=name, first page                  0.07      0.55         413       419  job_name_id_idx
FAILED + ordering=name, row 60,000                  0.09      0.58         419       426  job_name_id_idx
search=protein (about 1 job in 15)                 59.26     60.83     999,999    11,960  SORT, Seq Scan
search=#12345 (a few jobs)                        182.77    204.46     999,999 1,004,840  job_created_id_idx
search=zzz (no match)                             376.95    414.08   1,000,000 1,004,839  job_created_id_idx
For contrast (the app does not run these):
OFFSET 500,000                                    127.14    180.17     500,051   502,476  job_created_id_idx
COUNT(*)                                           21.41     21.86     999,999    11,832  Seq Scan
latest-status subquery = FAILED                     0.45      2.88         927     2,399  job_created_id_idx, jobstatus_job_ts_id_idx
latest-status subquery, no match                 3466.10   6368.70   2,000,000 5,004,839  job_created_id_idx, jobstatus_job_ts_id_idx
current_status, no match                            0.01      0.06           0         3  job_status_created_id_idx
```

`python -m perf.http_bench` (whole requests through nginx):
```
request                                           n median ms    p95 ms    max ms
default, first page                              50       1.1       5.7      18.9
default, from row 500,000                        50       1.3       1.8       4.2
status=FAILED, first page                        50       1.0       1.6       2.3
status=FAILED, from row 60,000                   50       1.3       1.6       1.7
ordering=name, first page                        50       1.0       1.4       1.6
ordering=name, from row 500,000                  50       1.2       1.8       2.0
ordering=-name, first page                       50       1.0       1.7       2.1
ordering=-name, from row 500,000                 50       1.2       1.5       1.9
FAILED + ordering=name, first page               50       1.2       2.0       2.3
FAILED + ordering=name, from row 60,000          50       1.4       1.6       1.8
search=protein (about 1 job in 15)               50      61.5     122.2     142.9
search=#12345 (a few jobs)                       20     192.3     226.0     228.5
search=zzz (no match)                            20     400.3     433.8     533.7
create                                           50       0.9       2.3       4.4
change status                                    50       1.7       2.5       3.1
delete                                           50       1.0       2.1       2.2
```

Scrolling 5,000 jobs. Every job appeared once, in the order the API returned it:

| | Brisk (171 s) | Very fast (32 s) |
|---|---|---|
| Most rows in the DOM | 29 | 29 |
| Longest frame / frames over 50 ms | 34 ms / 0 | 67 ms / 2 |
| Loading placeholder on screen | 0 ms | 0 ms |
| JS heap | 3.9 → 6.6 MB | 3.9 → 6.7 MB |
| Status change: shown / saved | 15 / 30 ms | 6 / 13 ms |
| Requests for that change | one PATCH | one PATCH |

Other measurements:
- **Rarer status + name ordering** (`--rare-status`): 8,060 matching jobs took 0.88 ms and read 5,982 rows.
  With 846 matches, Postgres switched to the status index and sorted them, in 6.7 ms. That's too high an
  estimate, because the index still held the rows I had just changed.
- **Uncached:** right after restarting Postgres, the page at row 500,000 took 0.28 ms. The operating system
  may still have had the data in memory.
- **Trigram index** (throwaway database only): 45 MB. Through nginx, the three searches took 1.4, 1.3 and
  0.6 ms. Creates, updates and deletes weren't measurably slower.

Afterwards no `jobdash-perf` containers, volumes, images or networks were left. Your main stack's containers
and volume matched what I recorded at the start. `make test`: exit 0, 8 passed. `make test-backend`: exit 0,
51 tests OK.

### Errors, redos and corrections

1. **A misleading column.** `explain.py` first had a "first ms" column, meant to show an uncached run.
   Capturing the SQL had already run the query, so it was cached. The column is now the slowest run, and I
   measured an uncached page separately.
2. **`--rare-status` crashed the first time,** because of an unescaped `%` in raw SQL. It now uses the ORM.
3. **I lost the first seeding time,** because the shell didn't write `time`'s output to my log file. The full
   rerun provided it.
4. **1 ms per request looked too fast to be true,** so I checked it before using it. `curl` and Node got
   medians of 2.3 and 2.2 ms, all rows came back, and the writes were in the database. `current_status` also
   matched the history for all 1,000,000 jobs.
5. **I first reported that nothing had crossed the limits,** and the README only gave the faster rare-status
   result. A review before finishing caught it, and I corrected both.
6. **I expected the common search to stop early and look fast.** It didn't: Postgres guessed there would be
   few matches and scanned the whole table.

### Flagged for my review

- **Search stays as it is.** A trigram index is cheap and very effective here, but it needs a migration and a
  Postgres extension, and the UI has no search box. The README lists it as the first next step.
- **No index for status + name (your decision).** By my own limits I had to ask, because the rare-status
  test sorted. I suggested leaving it, and you agreed: it sorted 846 rows in 6.7 ms, far below 100 ms, and that time is too
  high an estimate. An index on `(current_status, name, id)` should remove the sort, but it costs disk space
  and work on every status change. I haven't measured it.
- **The subquery alternative isn't slow for common statuses** (0.45 ms). `current_status` pays off when few
  jobs match: 0.01 ms against 3.5 s. The README shows both.

### Left unverified

- **Many users at once.** Everything was measured one request at a time.
- **Other hardware.** This Mac is fast, and disk writes in Docker Desktop may be quicker than on a server.
- **Real data.** Seeded jobs are spread evenly over 90 days, and the rarest status is 8% of them.
- **Scrolling past 5,000 jobs,** and scrolling with a real GPU or on a phone.
- **`docs/prompt-log.md`** has new lines from the hook, left uncommitted for you.

### My notes

I asked for the measurement scripts to be kept in `perf/`, so the README's numbers can be reproduced. The
limits for "slow" were set before measuring. I decided against a fourth index for status filter + name
sort: the worst case was about 7 ms, not worth extra work on every status change. The trigram index for
search was tested and deferred.

## Phase 5a: Filters, job details, history and toasts (2026-12-12, Claude Code, plan mode first)

**Goal:** three stretch goals (filter and sort, job details, status history), plus toasts, a favicon, page
titles and 404 pages, in the Phase 2 design language.

### My choices

- **Fix name sorting.** While planning, I found that Postgres here sorts names by byte value, so "Zebra" came
  before "apple". You chose the migration over leaving it.
- **Timeline wording.** I planned "for … so far" for every current status. You limited it to Pending and
  Running. Finished jobs say when it happened ("Completed · 3 days ago").
- **Toasts built by hand,** as you preferred. React Router is the only new dependency.

### What was done

- **Backend:** `GET /api/jobs/<id>/statuses/` (newest first, always two queries), and migration `0002`, which
  gives `Job.name` a language-aware (ICU) collation.
- **Toolbar:** status chips are links, so Back, Forward and "open in new tab" work. The sort menu shares its
  behavior with the status menu (`RadioMenu`). Both live in the URL.
- **Cache rule:** the default view is still edited in memory. Filtered and sorted views are refetched once the
  server has answered.
- **Details page** with the history timeline. The back link keeps the filter, sort and scroll position.
- **Toasts,** announced once by the existing live region.
- **E2E:** 5 new tests, 13 in all. `perf/` now also measures the history query.

### Verification (real output)

| Check | Result |
|---|---|
| Lint, build, E2E typecheck | exit 0 each |
| `make test-backend` | exit 0, "No changes detected", 57 tests OK (51 before) |
| Suite 5 times in a row on one stack | 13 passed each time (5.2 to 5.8 s) |
| `make test`, twice | exit 0 both times, 13 passed (5.2 s and 5.3 s) |

**On amd64:** the new collation needs a Postgres built with ICU. The amd64 `postgres:17-alpine` image has it
and sorted a test table correctly (emulated). I didn't run the whole stack on amd64 again.

After that, no containers, volumes or networks from the test stacks were left. Your main stack stayed
stopped, and its data wasn't touched.

**Do the new tests catch bugs?** I broke the app on purpose, then reverted:

| What I broke | Result |
|---|---|
| No refetch of filtered lists, history not reloaded, delete stays on the page, 404 not handled | `make test` exit 2: the 4 matching tests failed, 9 passed |
| New jobs added to the top of every list, and no refetch | `make test` exit 2: only the sorting test failed, 12 passed |

The new collation test was also run before the migration, and it failed as it should.

**Behavior checks that aren't committed** (21 passed in the end): rollback in a filtered view, overlapping
status changes, scroll position after going back at 1280px and 375px, toast timing and reduced motion,
keyboard, touch, odd job IDs, and no sideways scrolling from 320px to 1280px.

**1,000,000 jobs again,** because of the new collation. Seeding took 51 s. Index sizes and rows read per list
page didn't change.

| Median, through nginx | Phase 4 | Now |
|---|---|---|
| Sort by name: first page / from row 500,000 | 1.0 / 1.2 ms | 1.0 / 1.3 ms |
| Search: common word / no match | 62 / 400 ms | 85 / 428 ms |
| One job's status history | – | 0.9 ms |

- **Search really is slower.** Separate runs vary too much to show by how much, so I also ran the
  app's own queries with both collations in turn, on the same data (database time):

  | Search | Old collation | New collation |
  |---|---|---|
  | Common word | 62 ms | 98 ms |
  | A few matches | 195 ms | 245 ms |
  | No match | 369 ms | 462 ms |

  The trigram index still works with the new collation (no match: 0.6 ms).
- **One status change in a filtered view, after scrolling 1,000 jobs,** sent one PATCH and reloaded 21 pages
  (44 kB) in about 0.3 s.
- **Scrolling 5,000 jobs:** at most 29 rows in the DOM, longest frame 50 ms, memory 4.3 → 7.2 MB.

### Errors, redos and corrections

1. **Going back on a phone landed on the wrong jobs.** Rows are about 78px tall there, but the list first
   assumes 64px, so the saved scroll position pointed elsewhere. My own check at 375px caught it. The list now
   remembers its row heights.
2. **Layout problems, found by looking at the screenshots.** At 375px: dates wrapped, the sort menu hung off
   its button, and toasts were off-center. At any width: the timeline line started too low, and long names
   squeezed "Delete this job?" onto three lines. All fixed, and the screenshots retaken.
3. **Some of my check scripts were wrong, not the app.** One ignored the space reserved for the scrollbar. One
   looked for a row that wasn't rendered. One photographed a seeded job instead of the demo job.
4. **My first figure for the search slowdown was wrong.** I timed a simplified query and wrote "about 90 ms"
   for every search. A review before finishing noticed that it didn't match the table above, so I measured the
   real queries.
5. **The same shell mistake as in Phase 3:** zsh doesn't split a variable into separate words, so my Docker
   command wasn't found.

### Flagged for my review

- **Deletes don't trigger a refetch, even in filtered views.** Your rule says to refetch there, but removing a
  row is always right. This was in the plan.
- **Lists count as fresh for 30 seconds.** Going back is instant, but a change made by someone else can take
  that long to show.
- **Migration `0002` runs on your next `make up`.** It rebuilds the name index and locks the jobs table while
  it does. I haven't timed it on a large table.
- **The JavaScript grew from 128 to 164 kB gzipped,** 32 kB of it from React Router. Vite now warns that the
  file is over 500 kB before compression. Loading the details page separately would help a little, but I left
  it.

### Left unverified

- **A focus race.** After you pick a status, the menu library moves focus back to the pill about 15 ms later. A
  script that starts typing elsewhere before that can lose its focus. People aren't that fast, and the menu
  code is the same as in Phase 2, so I left it.
- **One odd run I can't fully explain.** In a loop of 25 scripted runs, one showed 2 toasts instead of 3. I
  think it was the same race, but I didn't confirm it. A later loop of 40 runs had no failures.
- **Real phones, screen readers and other browsers.** Everything ran in Chromium.
- **Unknown URLs return HTTP 200.** The 404 page is drawn by the app, not sent by nginx.
- **Very long histories.** The history endpoint returns every entry, without pages.
- **`docs/prompt-log.md`** has new lines from the hook, left uncommitted for you.

### My notes

I chose a separate job page rather than a pop-up, because it covers two stretch goals (details and
history) and is simpler. I approved the language-aware collation so "Name A–Z" sorts the way people expect,
and changed the timeline wording so finished jobs read naturally.

## Phase 5b: Header search and create, Sonner toasts, delete dialog (2026-12-12, Claude Code, plan mode first)

**Goal:** search, a compact way to create jobs, and a confirmation dialog for deleting, without anything that
adds risk to `make test`: no backend, API or migration changes. Also: fix the menu focus race from Phase 5a,
and the bundle-size warning without raising the limit.

### My choices

- **You cut my first plan down.** It had a trigram index, a `status_changed_at` field ("Running for 2h" in the
  list), multi-select filters, and a ⋯ menu per row. You kept search, create, toasts and the dialog, and moved
  the rest to the README's "Left out on purpose", each with why.
- **A visible trash button on every row,** because the brief asks for a delete button, and a Radix AlertDialog
  instead of the red inline confirm. The same on the job's page.
- **Three new dependencies,** approved in the plan: `cmdk` 1.1.1, `sonner` 2.0.8 and
  `@radix-ui/react-alert-dialog` 1.2.4 (which brings `@radix-ui/react-dialog` 1.3.4, shared with cmdk). The
  lockfile gained exactly those 4 packages, and still has 4 Linux-only entries, as before.

### What was done

- **The focus race, fixed first.** After you pick a status, Radix focuses the pill again about 15 ms later. A
  script that had already moved focus elsewhere lost it. That is the likely reason the third job in the
  1-in-25 run of Phase 5a was never created: a forced-timing script reproduces it every time. `RadioMenu` now
  leaves focus alone if it has moved on.
- **A sticky header** on every page, with a search button and a + button. One of them is open at a time.
  - **Create:** + opens a field; Enter or + creates; the field stays open for the next name, and closes with
    Escape or a click elsewhere only when empty. Same validation and server errors as before. The empty list
    has a "Create your first job" button.
  - **Search** (cmdk): ⌘K / Ctrl K or "/", from 3 characters and a 200 ms pause, the 10 newest matches.
    Arrows and Enter or a click open the job, Escape clears, then closes. Enter waits for the results of what
    was typed. Hint, loading, no results, and an error with Retry.
- **Toasts on Sonner:** stacked bottom right, newest in front, fanned out on hover. One line each, with long
  names cut by CSS only. Sonner's list is the only live region that announces them.
- **Delete dialog:** "Delete {name}? This also deletes its status history." Focus starts on Cancel, returns
  to the trash button, and moves to the list's heading once the row is gone. The page doesn't shift while the
  dialog is open.
- **Rows:** "#12 · created 3h ago" under the name, in place of the time column. **Short units everywhere**
  ("3h ago", "for 2h 14m so far"), from our own formatter.
- **Bundle:** the job page and 404 page load on demand, and React with the router is a file of its own. The
  list fetches the job page when the browser is idle. A page that fails to download shows the crash page.
- **E2E:** 10 new tests, 23 in all.

### Verification (real output)

| Check | Result |
|---|---|
| Lint, build, E2E typecheck | exit 0 each, after every commit |
| `make test-backend` | exit 0, "No changes detected", 57 tests OK (backend unchanged) |
| Suite 5 times in a row on one stack | 23 passed each time (10.4 to 10.7 s) |
| `make test`, twice | exit 0 both times, 23 passed (10.4 s and 10.7 s) |

After that, no containers, volumes or networks from the test stacks were left. Your main stack kept running
the whole time, untouched; there are no new migrations for it.

**Bundle sizes** (minified / gzipped):

| | One file before this phase | One file after toasts, dialog and create, before search | Now |
|---|---|---|---|
| App | 516 / 164 kB | 558 / 175 kB | 254 / 80 kB |
| React and the router | (in the app) | (in the app) | 318 / 100 kB |
| Job page, 404 page | (in the app) | (in the app) | 4.1 / 1.7 kB, 0.4 kB |

No more size warning, and the 500 kB limit is unchanged. The split moves code rather than removing it: all
the files together are about 577 kB, more than the 558 kB measured before search was added. The lazy pages
are only 4.5 kB. I didn't record the one-file size with search in it.

**Do the new tests catch bugs?** I broke each behavior on purpose, rebuilt, and ran the tests, then restored
the file. Every one was caught:

| What I broke | Caught by |
|---|---|
| The focus race fix removed | "focus moved elsewhere…" (4 of 5 runs; the race script failed 3 of 3) |
| + submits on the second click of a double-click; + as a submit button | "the + button opens an empty field…" (both) |
| Enter allowed on stale results; cmdk filtering on; "/" while typing; a click in the panel takes focus; the way back from a job's page; Home jumps to the list | the 5 search tests (each caught by at least one) |
| The empty list's button doesn't refocus an open Create; closing Create drops the draft; a click on Search with an empty Create | "an empty list…", "search and create take turns…" |
| A second live region announces toasts | "a job leaves the Failed view…" |
| The dialog doesn't return focus; Cancel deletes; no focus to the heading after a delete | the two delete tests |

**Checks that aren't committed** (all passed): Tab order (title, search, create, filters); reduced motion turns
off both grow animations; a status menu closes once its pill slides under the header; Tab onto a pill under
the header scrolls it clear; scroll position after Back (1500 → 1500); search and create by touch at 375px;
a blocked trash button doesn't open the dialog; no console warnings on a direct load of a lazy page; the job
page is fetched before the first click; a failed download shows the crash page; creating from a job's page
puts the job at the top of the list. Screenshots at 1280px and 375px of every new state.

### Errors, redos and corrections

1. **My keyboard test for the focus fix was wrong.** It pressed ArrowDown right after the menu opened, before
   Radix had focused the first item, and the key was lost: 6 of 6 runs failed, with and without the fix. It
   now waits for each item to have focus before the next key.
2. **A commit took files from another.** The deletions of the old toast files were already staged, and went
   into a one-line test commit. `git log --stat` showed it; I rebuilt the two unpushed commits so each holds its
   own files, and now check what is staged before every commit.
3. **The advisor caught a design bug before I wrote it:** making + a submit button once Create is open would
   have submitted the empty field on the very click that opens it. + is always a plain button now, and a
   mutation test proves that change would be caught.
4. **A double-click left focus on +**, not in the field. The second click is ignored, and now gives focus back
   to the field. Found by the new test.
5. **Two of my mutation runs reported "caught" or "not caught" about the wrong code.** A mutation that left a
   variable unused failed TypeScript, the stack kept running the previous build, and my script hid the build
   output. One "passed" (search, Enter on stale results) and one repeated the previous run's failures exactly,
   which gave it away. I redid them with edits that compile, and the scripts now stop when a build fails. A
   third mutation (a nested live region) wasn't the regression its test is about; I replaced it with a second,
   separate region, which the test catches.
6. **A real bug, found by a scripted check, that my E2E test had missed:** with Create open and empty, one
   click on Search did nothing. Create closed on pointer down, its field vanished, and the search button moved
   before the click landed. My test had typed a draft first, which keeps Create open. Fixed, and the test now
   starts with an empty Create.
7. **Script mistakes, not app bugs:** Playwright won't click a button with `aria-disabled="true"` (it waits for
   it to be enabled); `locator.focus()` doesn't scroll, so my first "focus clears the header" check proved
   nothing until I used a real Tab with the pill under the header.
8. **My plan quoted the trigram index at 1.5 ms for a common word.** The records say 1.4 ms, measured before the
   collation change; only the no-match case (0.6 ms) was measured after it. The README now says exactly that.
9. **Lint caught a state update inside an effect** (clearing the old error when Create closes). It now happens
   during render, the pattern React documents for this.

### Flagged for my review

- **The component is `DeleteJobButton`, not `DeleteJobDialog` as planned:** it holds the trash button and its
  dialog.
- **Escape in a non-empty Create does nothing,** so a half-typed name is never lost by one key. Search's Escape
  clears instead. Tell me if Create should clear too.
- **Search closes when focus moves out with Tab,** Create doesn't. Create keeps its draft either way.
- **Search results aren't cached between searches** (`gcTime: 0`), so a status changed elsewhere is never shown
  stale in them. Typing a term again repeats its request.
- **"m" is minutes and "mo" months** in the short units.
- **Sonner's own Alt+T shortcut** (jump to the toasts) is on, as is its label "Notifications alt+T".
- **A blank page while a lazy page downloads** on a direct visit to a job, for a few milliseconds here.

### Left unverified

- **The original 1-in-25 loop wasn't repeated** with the fix in place. The forced-timing reproduction fails
  without the fix and passes with it, and the suite passed 5 times and `make test` twice.
- **⌘K on a Mac.** The tests run Chromium on Linux, so only Ctrl K was tested. The Mac branch is one line.
- **Real screen readers.** I checked the live regions in the DOM: one per toast, and the search's count.
  How each reader announces cmdk's combobox, I didn't hear.
- **Safari, Firefox and real phones.** Safari has no idle callback; the preload falls back to a 1 s timer,
  untested. Touch was emulated in Chromium.
- **`docs/prompt-log.md`** has new lines from the hook, left uncommitted for you.

### Follow-up: header and create redesign (2026-12-13)

**My decisions:**
- The header has the logo and title on the left and an always-visible search bar on the right, "Search
  jobs…" with the ⌘K / Ctrl K hint inside. No expanding search icon. Results and keys work as before.
- No + in the header. A quiet, outlined "New job" goes at the right end of the toolbar, after the sort
  menu. It slides open a full-width create row below the toolbar: about 300 ms, easing out, off under
  reduced motion. Same rules as before, and "Create your first job" opens the same row.
- No filled blue buttons in the header or toolbar; blue is a small accent.
- Lucide's Layers icon in the text color replaces the blue chip. The favicon is a black tile with a white
  stack, and must show on light and dark tabs.
- Remove the old expanding-icon code; at 375px the search can shrink, the toolbar wraps, and New job
  stays easy to reach.

**What was done:**
- `HeaderSearch` is always rendered; "open" now means its results panel is showing. A click in the bar,
  typing, ⌘K / Ctrl K or "/" opens it. Escape clears, then closes the results, and focus stays in the
  bar. A click elsewhere or Tab out closes them and empties the bar.
- **cmdk always marks its field `aria-expanded="true"`,** and its own value comes after ours, so a
  prop can't change it. `HeaderSearch` sets the attribute itself, and React leaves it alone afterwards.
- `CreateJobRow` replaces `HeaderCreate`, and its state lives in `JobsPage`. New job only opens the row
  or moves focus back into it; it never closes it, so it can't lose a draft.
  - The row slides by growing a grid row from `0fr` to `1fr`.
  - Clipping alone would leave a closed row focusable, read by screen readers and "visible" to
    Playwright. So it is `inert` at once, and `visibility: hidden` once it has slid shut. On opening it
    is visible at once, so focus can move in straight away.
- **An empty row closes on `click`, not on pointer down.** Closing moves the whole list up, and with
  pointer down the click would land on a different row. This is the same bug class as the "one click
  from an empty Create to Search" fix earlier in this phase. That fix's code went with the header
  Create.
- Removed `HeaderCreate`, the header-action context (`useHeaderActions`), the `primary` and
  bottom-tooltip options of `IconButton`, the `grow` animations and `--color-accent-hover`.
- At 375px the title wraps onto two lines rather than being cut. The bar keeps at least 9.5rem, and
  while the results are open the title shrinks to its logo.
- **Bundle:** the app file is 253.61 kB (80.21 kB gzipped), so the README's 254 / 80 kB still holds.

### Verification (real output)

| Check | Result |
|---|---|
| Lint, build, E2E typecheck | exit 0 |
| The logo commit alone (`git archive`) | lint and build exit 0 |
| `make test-backend` | exit 0, "No changes detected", 57 tests OK (backend unchanged) |
| Suite 5 times in a row on one stack | 23 passed each time (13.6 to 13.9 s) |
| `make test`, twice | exit 0 both times, 23 passed (13.8 s and 13.6 s) |

No test containers, volumes or networks were left afterwards.

**Did the changed tests catch bugs?** Every break was caught:

| What I broke | Caught by |
|---|---|
| The row closes on pointer down | "a half-typed name stays…": with motion off, the click on a job no longer opens it |
| A closed row isn't hidden | "New job opens an empty field…" and "a half-typed name stays…" |
| New job toggles the row | 4 tests, including the double-click one |
| Escape closes a row that has text | "a half-typed name stays…" |
| Search always says it is expanded | "opens with its shortcuts…" |
| Escape takes focus out of the search | "opens with its shortcuts…" |
| A second open doesn't move focus back into the row | "an empty list offers…" |

**Scripted checks** (not committed):
- **Slide:** the row's height by frame was 0, 15, 27, 38, 47, 53, then 56 px, over about 300 ms. Under
  reduced motion it is 56 px from the first frame.
- **List:** with the row open and showing an error, I scrolled to 2,000, 6,000 and 9,300 px. The list
  had no gaps; its once-measured offset is covered by overscan.
- **Tab order:**
  - Row closed: title, search bar, the six filters, sort, New job, then the list. The closed row is
    skipped.
  - Row open: New job, Job name, Create, then the list.
- **Touch at 375:** New job, Create, the search bar and a result all work by tap.
- **Phone header at 375:** the title is on two lines, the bar is 152 px wide, and "Search jobs…" fits.
  This holds both with a desktop scrollbar and on an emulated phone.
- **Favicon:** drawn at 16, 32 and 64 px on white, light gray and two dark tab colors, in light and dark
  mode. It shows on all of them.
- **Screenshots at 1280px and 375px:** the header, the toolbar with New job, the row open with an error
  and with text, and search results.

### Errors, redos and corrections

1. **My mutation script reverted two files and broke the working tree.** It put files back with `git
   checkout`, which restores the last commit, and this work wasn't committed yet:
   - `JobsPage.tsx` and `HeaderSearch.tsx` went back to their committed versions.
   - The new files were untracked, so `CreateJobRow.tsx` and its CSS couldn't be put back at all, and
     kept three of the mutations.

   Four later mutations then reported "build failed", and `git status` showed why. I re-ran my edit
   scripts and reversed the mutations by hand. The rebuilt bundle had the same content hashes (JS and
   CSS) as before the damage. The script now restores each file from a copy, and I reran all seven
   mutations.
2. **The search icon sat on top of the placeholder.** The bar's left padding was overridden by the
   padding it composes from the create row's CSS, which now loads later. A two-class selector fixes it
   whatever the load order. Found in the screenshots.
3. **The phone header took two goes.** At first the title was cut off ("Job Management Das…") next to a
   108 px bar. Letting it wrap then gave three lines, because a desktop scrollbar takes 15 px at 375. I
   measured "Job Management" (134 px) and set the bar's minimum from that.
4. **A screenshot showed the page scrolled 73 px after clicking Create.** I traced it with probes: a DOM
   click didn't scroll, so it wasn't the app. Playwright scrolls and retries when it clicks a button
   that is still sliding open. The screenshot test now waits for the slide, and CLAUDE.md notes it.
5. **Lint rejected a ref inside an object literal** passed as a prop, as reading a ref during render.
   The toolbar takes flat props instead.
6. **A test check of mine would always have failed:** an empty cmdk results list has no height, so
   `toBeVisible()` fails on it. The test checks the hint text instead.

### Flagged for my review

- **Create is now only on the list page.** To create from a job's page, go back first. A half-typed name
  is lost when you leave the list, because the row belongs to that page; it survives filter and sort
  changes.
- **New job isn't in the sticky header,** so after scrolling far down it is out of sight until you
  scroll back up.
- **Escape on an empty search bar keeps focus in the bar** (there is no button to return it to). Closing
  the results empties the bar.
- **Links in this app aren't blue;** they take the text color. So blue is only in focus rings, the
  focused field's border and running jobs. **Settled:** you chose to keep them that way, not even
  blue on hover. A job's name gets an underline on hover; "Back to jobs" goes from gray to black.
- **Create is outlined like the other buttons,** so there is no filled primary button anywhere now.
- **The ⌘K / Ctrl K hint inside the bar is hidden on phones, in windows 640px wide or less, and on
  touch screens** (`pointer: coarse`, which includes touch laptops and iPads with a keyboard). It also
  goes once there is text, to make room for the spinner. The shortcuts still work everywhere.

### Left unverified

- The favicon in real browser tabs: I only drew it on tab-colored backgrounds in Chromium.
- Safari: `:has()`, `overflow: clip` and `inert` are all supported since Safari 15.4 to 16, but I
  haven't run Safari.
- Real phones.

### My notes

Before approving, I checked the plan against the brief: I kept a visible delete button, because the brief
asks for one, and cut the scope to avoid migrations on the `make test` path. After trying the result, I moved
search to an always-visible bar and "New job" into the toolbar, and chose a black stack logo. I asked for the
one-in-25 missing toast to be investigated instead of ignored; it turned out to be a real focus bug.

## Phase 6: Review and fixes (2026-12-13, Claude Code, plan mode first)

**Goal:** a strict review of the whole repo against the brief and CLAUDE.md §12, with no changes,
then fixing what you approved.

### My choices

- **The review first, on its own:** a prioritized list grouped into must fix, should fix, nice to have,
  and leave as is (with a reason). Nothing changed until you had read it.
- **Fix every must and should item,** in the proposed order. Also:
  - rerun the scroll measurement and update the README's figures (S13)
  - a small set of frontend unit tests (Vitest, React Testing Library) for `utils/time.ts`,
    `utils/listParams.ts`, the cache edits and the create form's validation, run by a new
    `make test-frontend` in a container, **not** part of `make test` (S15)
  - one nice-to-have only: a time limit on the stack's startup, so `make test` fails with logs
    instead of hanging
- **Flagged for my review:** "Time spent" and your reflections in the README; "Model", "Why this approach" and
  "My notes" here.

### How the review was done

- Three read-only reviewer agents went through the backend and Docker setup, the frontend, and the
  E2E tests. I checked the README, the docs, hygiene and the perf numbers myself.
- Every finding was checked against the code before it went on the list. Docker was down during the
  review, so two findings were marked as reasoned, not reproduced: the delete race (S7) and gzip (S17).
- Result: 4 must fix, 17 should fix, 27 nice to have, and a "leave as is" list. Every core requirement
  and 4 of the 5 stretch goals were met; the frontend unit tests were missing.

### What was done

| Commit | Items |
|---|---|
| `test(e2e)`: wait for the list before Ctrl K; `expect` timeout 10 s | M3 |
| `fix(backend)`: deletes go through `services.delete_job`, which locks the job | S7 |
| `fix(infra)`: TCP health check for the db; nginx no longer forwards `Host`; exact Python pins; no fixed host port for `make test` | S3, S8, S6, S1 |
| `chore(make)`: Playwright results copied out on failure; `STARTUP_TIMEOUT`; `make lint` | S5, S14, the nice-to-have |
| `fix(frontend)`: Enter on search's Retry; busy Retry buttons; one Spinner and one field style; dead code and stale comments | S9, S10, S12 |
| `test(e2e)`: a failed create (400, then 500); Retry by keyboard; loading the next pages; the click-elsewhere fix | S11, S9, S2, S4 |
| `test(frontend)`: 55 Vitest tests and `make test-frontend` | S15 |
| `docs`: README sections, CLAUDE.md drift, this section, the scroll figures | M1, M2, S13, S16 |

S17 (gzip for `text/javascript`) was dropped: nginx 1.30.9 serves `.js` as `application/javascript`,
which is already compressed (`Content-Encoding: gzip` on the bundle).

### Verification (real output)

- **The delete race, reproduced before the fix.** A new test holds a status change open in one thread
  and sends a DELETE from another. On the old code it failed:
  `IntegrityError ... violates foreign key constraint ... Key (id)=(559) is still referenced`. After the
  fix: `Ran 59 tests ... OK`, and the race test passed 10 runs out of 10.
- **The app at any address:** with `Host` headers `localhost:3400`, `192.168.1.50:3000` and
  `my-vm.local`, every API call returned 200. Before the fix, an IP or a hostname got 400.
- **The db health check:** one fresh Postgres, both checks polled in turn until TCP answered. Both
  were down 7 times; then the socket answered 3 times while TCP didn't (the temporary init server);
  both were down once while it restarted; then TCP was up. So a socket check can pass too early.
- **No fixed port:** with port 3100 held by another container, `make test` still passed (23 tests, as
  it was then). `make -n` shows port 3100 only with `KEEP_STACK=1`.
- **Results on failure:** with a deliberately failing spec, `make test` printed `1 failed, 23 passed`,
  exited 2, left `trace.zip` and `error-context.md` in `e2e/test-results` (owned by you, not root), and
  left no containers.
- **The time limit:** with `DJANGO_ALLOWED_HOSTS=example.com STARTUP_TIMEOUT=20`, the backend never got
  healthy; `make test` printed `!! Still not healthy after 20 s.` and the logs (`DisallowedHost`), and
  exited 2 after 21 s.
- **`make lint`:** exit 0. A non-null assertion in `time.ts` made it exit 2 with
  `no-non-null-assertion`; a type error in the E2E helpers made it exit 2 with TS2322.
- **The click-elsewhere test (S4):** run alone on an empty database, it timed out: the trace shows 61
  retries with `<html> intercepts pointer events`. After the fix it passed alone, as did both new E2E tests.
- **Mutation checks for the new E2E tests:** with Enter on Retry cancelled again, the server's field
  errors ignored, or next pages never loaded, each new test failed; restored from copies.
- **The frontend fixes, in the browser:** spinners turn in the Create button, the search bar and the
  footer's Retry, and the Running icon turns in rows but not in the filter link; the footer's Retry
  shows `aria-busy="true"` while retrying; both text fields have the same height, border and radius.
- **Unit tests:** `Tests 55 passed (55)`. Breaking six rules one at a time (UTF-16 length, no trim,
  every list treated as the default, no de-duplication on prepend, three units in a duration, the
  default ordering kept) each failed at least one test. A type error in a test file fails `tsc -b`, so
  the build checks the tests; the main bundle kept the same hash (`index-xq7m0sGE.js`, 253.74 kB).
- **E2E suite:** 25 passed.
- **Scrolling 5,000 jobs** (1,000,000 seeded with `--seed 42`, `jobdash-perf` stack), run twice:

  | | Brisk, run 1 | Brisk, run 2 | Very fast, run 1 | Very fast, run 2 |
  |---|---|---|---|---|
  | Time | 139.7 s | 138.3 s | 28.7 s | 27.3 s |
  | Most rows in the DOM | 29 | 29 | 29 | 29 |
  | Longest frame / frames over 50 ms | 83 ms / 7 | 133 ms / 9 | 100 ms / 2 | 33 ms / 0 |
  | Long tasks (over 50 ms) | 0 | 4, longest 97 ms | 1, 82 ms | 0 |
  | Placeholder on screen | 0 ms | 0 ms | 0 ms | 0 ms |
  | JS heap | 4.8 → 7.7 MB | 4.8 → 7.8 MB | 4.8 → 7.9 MB | 4.8 → 7.9 MB |
  | Status change: shown / saved | 18 / 53 ms | 14 / 31 ms | 9 / 24 ms | 15 / 21 ms |

  Every job appeared once, in the order the API returned it, and the status change sent one PATCH.
  Phase 4 measured 34 / 67 ms for the longest frame and Phase 5a 50 ms. The README gives the range.
- **Without the delete lock,** the race test fails (`FAILED (failures=1)`); restored from a copy.
- **Final runs, after every commit but this note:**
  - the E2E suite 5 times in a row: `25 passed` each time (15.0 to 15.9 s)
  - `make test` twice: exit 0, `25 passed` both times, no test containers left
  - `make test-backend`: `No changes detected`, `Ran 59 tests`, `OK`
  - `make test-frontend`: `Tests 55 passed (55)`
  - `make lint`: `==> Lint and type-check passed`
  - a fresh `git clone` of the repo, `make test` twice: exit 0, `25 passed` both times. Docker's build
    cache was warm, so this didn't test a first build from nothing.

### Errors, redos and corrections

1. **My review overstated S10.** It said the list, job and history Retry buttons gave no feedback. On a
   first load that fails, Retry already turns the page back into the loading skeleton; the gap was the
   list's footer and a failed refresh. A browser check found it, and the commit message says so.
2. **S17 was a false alarm,** checked once Docker was up (see above).
3. **The first lone run of the click-elsewhere test lost its error,** and the next run passed, because the
   failed run had left a job behind and made the page taller: the bug itself. I recreated the database
   before each run and kept the trace.
4. **A safety check blocked one shell edit** of the Makefile (it couldn't parse `$$` and `$(if ...)` in a
   heredoc). Nothing was changed; I made the edit with the editor tool instead.
5. **Lint rejected my first unit test file:** `String(init?.body)` could stringify an object
   (`no-base-to-string`). The tests read the body through a small checked helper now.
6. **A test name read "rejects an whitespace-only name"**; fixed.
7. **The first scroll run looked like a slowdown:** 83 and 100 ms longest frames, against 50 ms in Phase 5a.
   A second run gave 133 and 33 ms. The runs differ more than the phases do, so the README gives the range
   rather than claiming a change either way. I found nothing paint-heavy in the CSS added since.

### Flagged for my review

- **`@testing-library/dom`** is in `devDependencies`: React Testing Library requires it as a peer. It isn't
  named in CLAUDE.md §3, which lists React Testing Library itself. No existing package version changed, and
  none of the 57 new packages has platform-specific binaries or install scripts.
- **The test packages are installed in the frontend's build stage,** because `npm ci` installs dev
  dependencies. The first build takes a little longer; the served image is unchanged.
- **`make test` publishes no port** unless `KEEP_STACK=1`, so there is no URL to open during a run.
- **`STARTUP_TIMEOUT` is 300 s.** It covers only starting the stack (and pulling the `postgres` image the
  first time): the images are built in an earlier, untimed step, so a slow first build can't trip it.
- **README trade-offs I drafted:** no sign-in, no live updates, and HTML errors from outside DRF. Check you
  agree with them.

### Left unverified

- **A second click on a busy Retry is ignored by the code, but untested:** Playwright won't click a button
  with `aria-disabled="true"`.
- **`docker cp` on a Linux host:** on macOS the copied results belong to you. On Linux they should belong to
  the user running `make`, but I haven't run it there.
- **Whether scrolling got slower since Phase 5a.** The longest frame varies too much between runs in
  headless Chromium without a GPU (33 to 133 ms) to tell. More runs, or a real browser with a GPU, would.

### Clean-room and amd64 checks (2026-12-13, after `ee76a44`, no code changed)

**Goal:** `make test` on a machine like the evaluator's, with no warm cache, and the E2E suite on
linux/amd64. Both ran in a fresh `docker:dind` container, one after the other, each deleted with its
volume before the next started. Only the committed files went in (`git archive HEAD`, 151 files, so not
the uncommitted prompt-log changes), plus `apk add make bash`. The dind is Docker 29.10.2 and
Compose v5.8.1 on Alpine 3.25. It has no `node`, `python3`, `psql`, `jq` or `curl`. It had 0 images
and 0 build cache before the run.

- **Clean room, first run:** exit 0, `25 passed (15.1s)`, **107 s** in all. That splits into building
  73 s (pulling four base images, `npm ci` twice, `pip install`, apt, the Chrome download, and 17 s to
  export the 3 GB E2E image), starting the stack 18 s (including the `postgres` pull) and the tests 16 s.
  The build log has no `CACHED` step. This closes the caveat above: the earlier fresh-clone runs had a
  warm build cache.
- **Clean room, second run** (same daemon, `make test` twice in a row): exit 0, `25 passed (14.9s)`,
  29 s. After each run the daemon held no containers, volumes or test network, only the built images.
- **linux/amd64:** `DOCKER_DEFAULT_PLATFORM=linux/amd64 make pull` (26 s), then
  `DOCKER_DEFAULT_PLATFORM=linux/amd64 make test`: exit 0, `25 passed (54.3s)`, 123 s (build 49 s,
  start 13 s, tests 61 s). Proof that it ran on amd64:
  - the daemon held only the amd64 variants of the base images
  - all three built images and `postgres` inspect as `linux/amd64`, and the backend, E2E and
    `postgres` containers print `x86_64` for `uname -m`
  - Playwright downloaded the `linux64` Chrome build, not `linux-arm64`
  - `npm ci` and the Vite build worked, so the lockfiles have the x64 native packages
- **The emulator was Rosetta, not QEMU.** Docker Desktop registers both for x86-64; inside an amd64
  container `/proc/self/maps` shows `/run/rosetta/rosetta`. The suite took about 3.6 times as long. The
  slowest test (a failed search and Retry) took 3.4 s, against 1.9 s natively, well inside the 10 s
  `expect` timeout. No test failed.
- **Cleanup:** both dind containers, their volumes and the `docker:dind` image were removed. The host's
  containers, volumes, networks and images (by platform) matched a listing taken before the checks.
  (The amd64 variants of the five base images on the host were there before; an earlier check had
  pulled them.) The host's build cache was unchanged (348 entries, 9.863 GB). The main `jobdash`
  stack and its data weren't touched.

**Limits:** this ran on the same Mac and network as before. Chrome came down in about 9 s, so a slower
connection mostly makes the build step longer (`STARTUP_TIMEOUT` doesn't cover it). The dind runs in
Docker Desktop's Linux VM, not on bare Linux. amd64 was emulated with Rosetta, not real x86 hardware or
QEMU, which is slower. Only Compose v5.8.1 was tried. The tests passed, so the `docker cp` of results on
failure still hasn't run on Linux.

### Seed data, screenshots and the playbook removed (2026-12-14, no app behavior changed)

- **Retry histories in `seed_jobs`:** four new paths (Pending, Running, Failed, Running, then still
  running, Completed or Cancelled, or a second failure before Completed) with weight 8 on top of the old
  100, so about 7% of jobs. Every status now lasts a time drawn log-uniformly per status (Pending 1 min
  to 2 h, Running 5 min to 10 h, Failed 2 min to 3 h). The old code spread the steps uniformly over up to
  12 hours, which could leave some only seconds long. A `make seed` of 200 jobs gave 11 retried (5.5%) and
  521 status rows.
- **Two new seed tests** (the retry share, shape and allowed transitions, with the invariant; and each
  step lasting 1 min to 10 h). Against the old command both fail (`0 not greater than or equal to 50`,
  and a step of 11 h 59 m); without the retry paths, the retry test fails. Restored from a copy.
- **`make seed`** (`COUNT`, default 200) runs `seed_jobs` in the stack from `make up`. With no stack it
  prints `!! The app isn't running. Start it with 'make up', then run 'make seed' again.` and exits 2.
  `make -n test` is identical before and after. **I didn't run it against your main stack,** which was up,
  because it would have added jobs to your data. I ran the same target against the throwaway project
  instead, by overriding `COMPOSE`: `Seeded 200/200 jobs`, exit 0.
- **Screenshots:** a throwaway Compose project (`jobdash-shots`, port 3300), seeded with that
  `make seed`. A Playwright script (in the session's scratch space, not committed) ran in the existing
  E2E image on the project's network: 1280 × 800 at 1×, reduced motion, after fonts loaded and with no
  skeleton or toast showing. `pngquant` (quality 70 to 90) and `oxipng -o4`, in a throwaway Alpine
  container, took the three PNGs from 301 kB to 87 kB. The job page shows #131, the double retry.
  The project was removed with `down -v --remove-orphans --rmi local`, and nothing named
  `jobdash-shots` is left.
- **`docs/prompts.md` deleted.** The README's AI section points to `docs/prompt-log.md` instead, in one
  sentence with the link it already had, and CLAUDE.md §4 and §11 no longer mention it. Its two
  mentions in this log are history, so they now say it was deleted. `prompt-log.md` still names it in
  two of your prompts; I left that file alone, as asked.
- **Links:** a script checked the 10 relative links and image paths in tracked Markdown against
  `git ls-files` (not the disk, which is case-insensitive and has ignored files), `#anchors` included:
  all resolve. A broken path, a bad anchor and a wrong-case image name were each caught.
- **Runs:** `make lint`: `==> Lint and type-check passed`. `make test-backend`: `No changes detected`,
  `Ran 61 tests`, `OK`. `make test`: `25 passed (14.8s)`, `==> All E2E tests passed`.

**Errors and redos:** my first run of the seed tests failed to start, because zsh doesn't split a
command held in a variable; I reran it under bash. The CLAUDE.md line for `docs/screenshots/` went into
the playbook commit, one commit before the folder.

**Flagged for my review:**
- **The timing change applies to every path,** not only the retries, so no history has seconds-long
  steps. The path weights are unchanged.
- **Pending and running jobs can still be old,** as before: a job created 27 days ago can still be
  running, and its page then says it has been running for about that long. Making all active jobs recent
  would fill the top of the newest-first list with them.
- **The perf figures are from the old seed.** The same `--seed 42` now makes different jobs, with about
  2.7 million status entries instead of 2.5 million (worked out, not measured). `perf/README.md` says so;
  I didn't measure again.

### Seed names, "ID 59" and search by ID (2026-12-14)

- **Seed names** are a job type and a parameter ("Protein folding · lysozyme 300K", "CFD wing sweep ·
  α=4°", "Nightly ETL · run #3"): 15 types, as before, so "protein" still matches about 1 job in 15, and
  262 names in all. A 200-job seed had 79 repeated names. A new test fails on the old format
  (`'' not found in [] : Model training #89338`).
- **Each row reads "ID 59 · created 2d ago",** like the job page's "ID". One E2E assertion changed.
- **Search by ID, backend:** with `search`, the list response also has `id_match`. When the text looks
  like an ID ("59", "#59", "ID 59", any case, optional space, up to 18 digits so it fits the bigint
  column), it's that job, on the first page, if the other filters allow it. It is never also in
  `results`, which stay the name matches for the text as typed. The first page of an ID search runs 2
  queries (a primary-key lookup, then the page), every other page 1. Ten new tests. Three deliberate
  breaks were each caught: not leaving the job out of `results` (2 tests failed), sending it on every
  page (2), and ignoring the status filter (1).
- **Search by ID, frontend:** `utils/searchTerm.ts` holds the same rule (20 unit tests). An ID searches
  from its first digit, and the ID match comes first with an "ID 59" tag, so Enter opens it. Two new E2E
  tests ("ID <id>" and Enter; a number, then "#<id>", listing the ID match first and "Run #<id>" by
  name). With the ID match hidden, both fail and the other 25 pass.
- **Perf scripts:** the "#12345 (a few jobs)" case matched seeded serial numbers, which are gone. It is
  now an ID search with no name match. `explain.py` checks how many queries each call runs, so that case
  now expects 2. The view runs the ID lookup first, so the query explained is still the name scan
  (checked: query 0 is `WHERE id = …`, query 1 the `UPPER(name) LIKE` scan). Not run on the million jobs.
- **Screenshots retaken** the same way as before, from a new `jobdash-shots` stack: job #41 ("Nightly ETL ·
  run #18") for the retry history, and "12" in search. 270 kB to 79 kB. The project was removed, and the
  main stack wasn't touched.
- **Runs, on the final code:** `make lint`: `==> Lint and type-check passed`. `make test-frontend`:
  `Tests 75 passed (75)`. `make test-backend`: `No changes detected`, `Ran 72 tests`, `OK`. `make test`:
  `27 passed (16.0s)`.

**Errors and redos:**
- **My first hint text broke an E2E test.** "Type a job's ID, or at least 3 characters of its name."
  wrapped onto two lines at 1280 px, the taller panel covered "New job", and the shortcuts test timed
  out after 30 s on that click (the trace showed where). The hint is now "Type at least 3 characters, or
  a job's ID.", shorter than the old one, with a comment saying why it must stay on one line.
- **I nearly broke `perf/explain.py`,** which checks how many queries each call runs. I read it before
  committing the backend, and moved the ID lookup before the page query so it explains the right one.
- **One sample of seed names printed nothing,** because the image still had a deliberately broken file
  from the check before; a rebuild fixed it.

**Flagged for my review:**
- **`id_match` is a separate field,** not the first entry of `results`, so `results` stays one ordered,
  paginated list. It's present only with `search`, and only on the first page.
- **The ID match follows the other filters:** `?status=RUNNING&search=59` gives no ID match if job 59
  isn't running.
- **The "ID 59" tag takes room from the name beside it.** In the screenshot, "FEA bracket · 50 kN load" is
  cut to "FEA bracket · 50 kN l…", like any long name in that panel.
- **The README's search timings predate the new names.** "protein" still matches about 1 job in 15, but I
  didn't measure again.

### Pre-submission check (2026-12-14, after `fdc9f5b`, docs only)

**Goal:** check every requirement in the brief against the repo, and run everything once more, without
changing code.

- **Runs:** `make lint`: `==> Lint and type-check passed`. `make test-frontend`: `Tests 75 passed (75)`.
  `make test-backend`: `No changes detected`, `Ran 72 tests`, `OK`. `make test` twice: `27 passed` both
  times (16.6 s and 16.1 s), exit 0, no test containers, volumes or networks left.
- **Clean room,** as before: a clone of `fdc9f5b` in a fresh `docker:dind` (0 images, 0 build cache, only
  `make` and `bash` added). `make test`: exit 0, `27 passed (16.3s)`, 119 s, no `CACHED` step. Then
  `make build`, `make up` (health `{"status":"ok"}`, `/` and `/jobs/123` both 200), `make stop` and
  `make clean`, all exit 0. Afterwards, the host's containers, volumes, networks, images and build cache
  matched a listing taken before, and the main stack wasn't touched.
- **History:** no commit ever added `assignment.pdf`, `.env`, `node_modules`, build output or test results.
- **Doc fixes:** the README's frontend tests row claimed React Testing Library for all 75 tests, but only
  the create form's 6 use it; the test summary didn't mention the ID-search tests; the README now says its
  timings predate the new seed, as `perf/README.md` already did; the lazy pages are 4.6 kB, not 4.5; the two
  remaining boxes in CLAUDE.md's definition of done are ticked; and a template comment left in this log is
  gone.

**Errors and redos:** my first launch of the runs failed at once, before running anything, because zsh
stops on a glob that matches no file (`rm -f runs/*.log` on an empty folder). I ran the script directly.

**Flagged for my review:** at the time of the check the repo had no remote; you've since pushed `a79ad63` to
GitHub, which adds only prompt-log lines to the commit the clean room tested. These doc fixes aren't
committed or pushed. amd64 wasn't run again: since the amd64 run at `ee76a44`, only the Makefile
changed among the build files (`make seed`), with no lockfile, Dockerfile or requirements change.

### My notes

I approved every must and should item from the review, plus frontend unit tests (all five stretch goals
done) and a startup time limit so `make test` fails instead of hanging. I asked for a clean-room run (an
empty Docker with only make and bash) and an emulated amd64 run, and both passed. Last, I added `make seed`
with realistic job names, an "ID 59" label, and search by ID that works like GitHub's, and deleted the
original prompt playbook because it no longer matched what I actually did.
