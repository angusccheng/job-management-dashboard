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
