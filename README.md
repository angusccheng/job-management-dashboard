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

TODO (required by the brief): pagination strategy, indexes, denormalized current status,
virtualized infinite list, measured results with 1M seeded jobs, and what I'd do next.

## Trade-offs and what I'd do next

TODO

## Time spent

TODO: about X hours (breakdown).

## AI usage and prompt engineering

TODO: write this in your own words, based on [`docs/ai-log.md`](docs/ai-log.md) and the
raw prompts in [`docs/prompt-log.md`](docs/prompt-log.md). Cover: tools and model, the overall
approach, how prompts were refined and why, what the AI got wrong and how it was caught and
fixed, and what you verified yourself.
