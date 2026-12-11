# AI usage log

Working notes that become the README's "AI usage & prompt engineering" section.
Raw prompts are captured automatically in [`prompt-log.md`](./prompt-log.md).
Claude appends a section per phase; **you** add your own notes under "My notes" each time.

## Setup

- **Tools:** Claude (chat) for reading the brief, planning and producing the starter kit
  (CLAUDE.md, Makefile, Compose, Dockerfiles). Claude Code for implementation.
- **Model:** _fill in (e.g. Claude Opus 5.5)_
- **Approach:** a written brief (`CLAUDE.md`) with hard constraints, an API contract and a
  definition of done. Phased prompts (`docs/prompts.md`), plan mode before each phase, small
  commits, and verification with `make test` after every phase.
- **Why this approach:** _your words. E.g. "The evaluator's first step is `make test` on a
  clean machine, so I made that constraint explicit up front and built a walking skeleton
  before any features."_

## Decisions I made (not the AI)

| Decision | Alternatives considered | Why |
|---|---|---|
| Denormalized `Job.current_status`, kept in sync by a service layer | Subquery annotation on the latest JobStatus | Index-friendly list/filter at millions of rows; history still in JobStatus |
| Cursor pagination | Offset/limit with page numbers | No `COUNT(*)`, constant cost on deep pages, stable during inserts |
| Playwright on `node:22-bookworm` | `mcr.microsoft.com/playwright` image | Evaluator only guarantees DockerHub |
| Same-origin nginx proxy for `/api` | CORS between two origins | Simpler, no CORS config, matches production setups |
| _add more as you go_ | | |

## Prompt refinements

| # | What I asked first | What went wrong / was missing | How I refined the prompt | Result |
|---|---|---|---|---|
| 1 | | | | |

## What the AI got wrong (and how I caught it)

| Issue | How I detected it | Fix |
|---|---|---|
| | | |

---

## Phase log

<!-- Claude Code appends "## Phase N" sections below. Add a "### My notes" subsection under each. -->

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

### x86_64 check (emulated, run after your review)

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

### Decisions after your review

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

### Decisions for you to review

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

_(yours)_
