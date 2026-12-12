# Prompt playbook

Paste these into Claude Code one phase at a time. Review the result and commit history between
phases, and write your own notes in `docs/ai-log.md` ("what I changed / what it got wrong").
Your raw prompts are logged automatically to `docs/prompt-log.md`.

Tips:
- Start each phase in **plan mode** (Shift+Tab cycles modes), read the plan, push back on
  anything you disagree with, *then* let it implement. Those pushbacks are great material for
  the "prompt refinement" part of the write-up.
- If a phase goes sideways, don't keep patching it in the same thread. `/clear`, then re-prompt
  with what you learned. Record that refinement in the log.
- Edit these prompts freely. They are a starting point, not a script.

---

## Phase 0: Walking skeleton (unattended, run before dinner)

```text
Read CLAUDE.md fully, then docs/assignment.pdf. This phase is the WALKING SKELETON ONLY.
I'm away for about an hour, so work autonomously: don't wait for me. If you're truly blocked,
write the blocker into docs/ai-log.md and stop.

Goal: a fresh clone passes `make test` end-to-end with a trivial test, BEFORE any real features.
The Dockerfiles, docker-compose.yml and Makefile already exist. Use them and change them only
if something is genuinely broken (explain any change in the log).

1. backend/: Django project `config` and app `jobs`. Settings from env vars as described in
   CLAUDE.md §8 (Postgres via POSTGRES_* vars, JSON-only DRF renderer, DEBUG off by default).
   Implement ONLY GET /api/health/ (runs SELECT 1, returns {"status":"ok"} or 503).
   No Job models yet.
2. frontend/: scaffold Vite react-ts (non-interactive), strict tsconfig per CLAUDE.md §9,
   `npm run build` = `tsc -b && vite build`, vite.config.ts with an /api proxy to
   http://localhost:8000. App renders an <h1>Job Management Dashboard</h1> and a line that
   calls /api/health/ and shows "API: ok" or "API: unavailable". Commit package-lock.json.
3. e2e/: its own npm package with an EXACT @playwright/test version (no ^), a lockfile and
   playwright.config.ts per CLAUDE.md §10 (BASE_URL env, chromium only, retries 0,
   list + html reporters). One smoke test: the page shows the heading and "API: ok".
4. Run `make test`. Iterate until it passes. Then run `make test` AGAIN to prove it's
   repeatable. Also run `make up`, check http://localhost:3000 responds, then `make stop`.
5. Commit in logical steps (Conventional Commits). Do not push.
6. Append a "Phase 0" section to docs/ai-log.md: what you did, every error you hit and how
   you fixed it, anything you changed in the provided Docker/Make files and why, and anything
   I should double-check.

Do not start Phase 1 work (models, CRUD, real UI).
```

---

## Phase 1: Backend models, services and API

```text
Phase 1: backend. Follow CLAUDE.md §6–§8 exactly. Start in plan mode: show me the models,
migrations, service functions, serializer/view design and the list of tests before writing code.

Implement: Job and JobStatus models with the specified indexes, services.create_job and
services.set_job_status (atomic, select_for_update), the /api/jobs/ endpoints per the contract
(cursor pagination, status filter, ordering with id tie-breaker, page_size cap), and the
seed_jobs management command. Write APITestCase tests for every bullet in §8, including
assertNumQueries on the list endpoint and a test that current_status always equals the latest
JobStatus. Run `make test-backend` and `make test` and paste the results. Commit. Update
docs/ai-log.md with a Phase 1 section.
```

---

## Phase 2: Frontend

```text
Phase 2: frontend. Follow CLAUDE.md §9. Plan first: component tree, hooks, the API client
types, and how optimistic status updates and rollback will work.

Build: typed API client + ApiError, TanStack Query hooks, JobsPage with CreateJobForm
(client validation + server error mapping), a virtualized infinite-scrolling JobList, JobRow with
StatusSelect and inline two-step delete, StatusBadge, ErrorBanner with Retry, EmptyState,
loading skeletons. Clean, responsive styling with CSS Modules + tokens. Accessible labels and
focus states. No `any`. Make sure `npm run build` passes with zero type errors, then `make test`
still passes. Commit. Update docs/ai-log.md.
```

Later change: a second round replaced `StatusSelect` with `StatusMenu` (Radix) and restyled the
delete step. See "Round 2" in the Phase 2 section of `docs/ai-log.md`.

---

## Phase 3: E2E tests

```text
Phase 3: replace the smoke test with real Playwright tests covering all five flows in
CLAUDE.md §10. Independent tests, unique data, role-based locators, no waitForTimeout.
Run `make test` twice in a row and paste both results. Then temporarily break something
(e.g. change the initial status to RUNNING), confirm `make test` FAILS with a non-zero exit
code, revert, and note that in the log. Commit. Update docs/ai-log.md.
```

---

## Phase 4: Performance

```text
Phase 4: performance. Seed 1,000,000 jobs with `seed_jobs` in the test-backend/dev stack, then:
- run EXPLAIN ANALYZE for: the first page of the list, a deep cursor page, filter by status,
  and order by name. Confirm the indexes are used and fix any that aren't.
- Check the UI stays smooth at that size (virtualization, page fetching).
Write the "Performance considerations" README section: what was implemented, measured
numbers, trade-offs (denormalized current_status vs subquery, cursor vs offset, search
limits), and what I'd do next at larger scale. Commit. Update docs/ai-log.md.
```

---

## Phase 5: Stretch goals (only if time allows, in this order)

```text
Phase 5: stretch goals, in priority order, committing after each: (1) filtering by status and
sorting by name/created date in the UI (the backend already supports it); (2) status-history
endpoint + view; (3) job details page at /jobs/:id with React Router; (4) frontend unit tests
with Vitest + React Testing Library for CreateJobForm and StatusMenu. Keep `make test` green
after each one. Update docs/ai-log.md.
```

---

## Phase 6: Review and README

```text
Phase 6: act as a strict senior reviewer for this take-home. Review the whole repo against
the assignment PDF and CLAUDE.md §12 (Definition of done). List concrete issues by severity:
correctness, missing requirements, type safety, error handling, test reliability, Docker/Make
problems, README gaps. Don't fix anything yet. Just give me the list.
```

Then fix what you agree with, and finally:

```text
Write the README per CLAUDE.md §12. Leave clearly marked TODO placeholders for "Time spent"
and for my personal reflections in the AI section. Draft the prompt-engineering write-up from
docs/ai-log.md and docs/prompt-log.md, but keep it factual. I will rewrite it in my own words.
```

Final check (do this yourself, by hand):

```bash
cd /tmp && rm -rf verify && git clone <your-repo-url> verify && cd verify && make test && make test
```
