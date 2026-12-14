# Performance measurements

The scripts behind the numbers in the main README's
[Performance considerations](../README.md#performance-considerations). They are not part of
`make test`. Like the rest of the repo, they only need Docker.

| File | What it measures |
|---|---|
| `explain.py` | Captures the SQL the job list API runs and explains it with `EXPLAIN (ANALYZE, BUFFERS)` |
| `http_bench.py` | Response times through nginx, one request at a time (median, p95, max) |
| `scroll.spec.ts` | Scrolls through 5,000 jobs in Chromium: rows in the DOM, frame times, memory |
| `common.py` | Shared by the two Python scripts: builds cursors for deep pages |

Everything runs in its own Compose project, `jobdash-perf`, on port 3200 with its own database.
**Don't point the scripts at a database you care about:** `http_bench.py` and `scroll.spec.ts` change
jobs. Run the commands in order, from the repo root, in bash or zsh.

## 1. Start the stack and seed 1,000,000 jobs

```bash
pc() { FRONTEND_PORT=3200 docker compose -f docker-compose.yml -p jobdash-perf --profile test "$@"; }

pc up -d --build --wait db backend frontend
time pc exec -T backend python manage.py seed_jobs --count 1000000 --seed 42
pc exec -T db psql -U jobs -d jobs -c 'VACUUM ANALYZE'
```

The README's figures were measured before `seed_jobs` added retry histories (14 Dec). The same
command now makes different jobs, with about 2.7 million status entries instead of 2.5 million
(worked out from the path weights, not measured).

Table and index sizes:

```bash
pc exec -T db psql -U jobs -d jobs -c '\dt+ jobs_*' -c '\di+ job*'
```

## 2. Query plans

```bash
pc run --rm --no-deps -v "$PWD/perf:/app/perf:ro" backend python -m perf.explain
```

- `--plans` also prints the SQL and the full plan of every query.
- `--rare-status` tests the status filter with name ordering for rarer statuses. It changes jobs in a
  transaction and rolls it back.

## 3. Response times

```bash
pc run --rm --no-deps -v "$PWD/perf:/app/perf:ro" backend python -m perf.http_bench
```

## 4. Scrolling

Takes about 4 minutes.

```bash
pc build e2e
pc run --rm --no-deps -v "$PWD/perf/scroll.spec.ts:/e2e/tests/scroll.spec.ts:ro" e2e npx playwright test scroll.spec.ts
```

## 5. Optional: a trigram index for search

The app doesn't have this index. To see what it would do, create it, then repeat steps 2 and 3:

```bash
pc exec -T db psql -U jobs -d jobs -c 'CREATE EXTENSION pg_trgm' -c 'CREATE INDEX search_trgm ON jobs_job USING gin (upper(name::text) gin_trgm_ops)' -c 'ANALYZE jobs_job'
```

## 6. Clean up

This deletes the `jobdash-perf` containers, database and images, and nothing else:

```bash
pc down -v --remove-orphans --rmi local
```
