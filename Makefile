# Job Management Dashboard: developer commands.
# Host requirements: make, docker, docker compose v2, bash. Nothing else.

SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE       ?= docker compose
APP_PORT      ?= 3000
TEST_PROJECT  ?= jobdash-test
TEST_PORT     ?= 3100
UNIT_PROJECT  ?= jobdash-unit
KEEP_STACK    ?= 0
# Seconds make test waits for the stack to become healthy before it fails with the logs
STARTUP_TIMEOUT ?= 300
# Jobs make seed adds to the running app
COUNT         ?= 200

# Main stack (make up / stop / clean)
DC      := FRONTEND_PORT=$(APP_PORT) $(COMPOSE) -f docker-compose.yml
# Isolated stack for E2E runs: own project name, own volume -> fresh DB every run.
# The tests reach it inside Docker, so it publishes no fixed port (0 = any free one) and a
# busy port can't fail make test. KEEP_STACK=1 publishes TEST_PORT, to look at it afterwards.
TEST_HOST_PORT := $(if $(filter 1,$(KEEP_STACK)),$(TEST_PORT),0)
DC_TEST := FRONTEND_PORT=$(TEST_HOST_PORT) $(COMPOSE) -f docker-compose.yml -p $(TEST_PROJECT) --profile test
# Isolated stack for backend unit tests
DC_UNIT := $(COMPOSE) -f docker-compose.yml -p $(UNIT_PROJECT)
# The E2E run's container: kept until its results are copied out, then removed
E2E_RUN := $(TEST_PROJECT)-e2e-run
# Images with the frontend's and the E2E tests' dependencies (make lint)
FRONTEND_DEV_IMAGE := jobdash-dev-frontend
E2E_DEV_IMAGE      := jobdash-dev-e2e

BASE_IMAGES := postgres:17-alpine python:3.13-slim node:22-alpine node:22-bookworm nginx:stable-alpine

.PHONY: help build up seed test stop clean logs ps pull test-backend test-frontend lint dev-backend

help: ## List available commands
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | \
	  awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

build: ## Build all Docker images (backend, frontend, e2e)
	$(DC) --profile test build

up: ## Start db + backend + frontend and wait until healthy (http://localhost:3000)
	$(DC) up -d --build --wait db backend frontend
	@echo ""
	@echo "  Job dashboard running at http://localhost:$(APP_PORT)"
	@echo ""

seed: ## Add COUNT random jobs (default 200) to the app started by make up: make seed COUNT=1000
	@if [ -z "$$($(DC) ps -q --status running backend 2>/dev/null)" ]; then \
	  echo "!! The app isn't running. Start it with 'make up', then run 'make seed' again."; \
	  exit 1; \
	fi
	$(DC) exec -T backend python manage.py seed_jobs --count $(COUNT)

test: ## Run Playwright E2E tests against a fresh, isolated stack (KEEP_STACK=1 to keep it up)
	@set -uo pipefail; \
	cleanup() { \
	  docker rm -f $(E2E_RUN) >/dev/null 2>&1 || true; \
	  if [ "$(KEEP_STACK)" = "1" ]; then \
	    echo "KEEP_STACK=1: test stack left running on http://localhost:$(TEST_PORT)"; \
	  else \
	    $(DC_TEST) down -v --remove-orphans >/dev/null 2>&1 || true; \
	  fi; \
	}; \
	wait_until_healthy() { \
	  $(DC_TEST) up -d --wait db backend frontend & \
	  local pid=$$! waited=0; \
	  while kill -0 $$pid 2>/dev/null; do \
	    if [ $$waited -ge $(STARTUP_TIMEOUT) ]; then \
	      kill $$pid 2>/dev/null; wait $$pid 2>/dev/null; \
	      echo "!! Still not healthy after $(STARTUP_TIMEOUT) s."; \
	      return 1; \
	    fi; \
	    sleep 1; waited=$$((waited + 1)); \
	  done; \
	  wait $$pid; \
	}; \
	save_results() { \
	  rm -rf e2e/test-results e2e/playwright-report; \
	  docker cp $(E2E_RUN):/e2e/test-results e2e/test-results >/dev/null 2>&1; \
	  docker cp $(E2E_RUN):/e2e/playwright-report e2e/playwright-report >/dev/null 2>&1; \
	  echo "!! Traces and screenshots: e2e/test-results. Report: e2e/playwright-report/index.html"; \
	}; \
	trap cleanup EXIT; \
	echo "==> Building images"; \
	$(DC_TEST) build || exit 1; \
	echo "==> Starting a fresh test stack"; \
	docker rm -f $(E2E_RUN) >/dev/null 2>&1 || true; \
	$(DC_TEST) down -v --remove-orphans >/dev/null 2>&1 || true; \
	if ! wait_until_healthy; then \
	  echo "!! Stack failed to become healthy. Logs:"; \
	  $(DC_TEST) logs --no-color --tail=200; \
	  exit 1; \
	fi; \
	echo "==> Running Playwright E2E tests"; \
	if ! $(DC_TEST) run --name $(E2E_RUN) e2e; then \
	  echo "!! E2E tests failed. Recent service logs:"; \
	  $(DC_TEST) logs --no-color --tail=100 backend frontend; \
	  save_results; \
	  exit 1; \
	fi; \
	echo "==> All E2E tests passed"

stop: ## Stop the running containers (data is kept)
	$(DC) --profile test stop

clean: ## Remove containers, volumes, networks and locally built images (main + test stacks)
	-$(DC) --profile test down -v --remove-orphans --rmi local
	-$(DC_TEST) down -v --remove-orphans --rmi local
	-$(DC_UNIT) down -v --remove-orphans --rmi local
	-docker image rm $(FRONTEND_DEV_IMAGE) $(E2E_DEV_IMAGE) >/dev/null 2>&1

logs: ## Follow logs of the main stack
	$(DC) logs -f

ps: ## Show container status of the main stack
	$(DC) ps

pull: ## Pre-pull all base images (handy to run once before you start)
	@for img in $(BASE_IMAGES); do echo "==> $$img"; docker pull $$img || exit 1; done

test-backend: ## Run Django unit tests inside Docker against Postgres
	@set -uo pipefail; \
	trap '$(DC_UNIT) down -v --remove-orphans >/dev/null 2>&1 || true' EXIT; \
	$(DC_UNIT) build backend && \
	$(DC_UNIT) run --rm backend sh -c \
	  'python manage.py makemigrations --check --dry-run && python manage.py test --noinput -v 2'

lint: ## Lint and type-check the frontend and the E2E tests, inside Docker
	@echo "==> Frontend: type-check and build"
	@docker build --target build -t $(FRONTEND_DEV_IMAGE) frontend
	@echo "==> Frontend: ESLint"
	@docker run --rm $(FRONTEND_DEV_IMAGE) npm run lint
	@echo "==> E2E tests: type-check"
	@docker build -t $(E2E_DEV_IMAGE) e2e
	@docker run --rm $(E2E_DEV_IMAGE) npm run -s typecheck
	@echo "==> Lint and type-check passed"

test-frontend: ## Run the frontend unit tests (Vitest) inside Docker; not part of `make test`
	@echo "==> Frontend: type-check and build"
	@docker build --target build -t $(FRONTEND_DEV_IMAGE) frontend
	@echo "==> Frontend: unit tests"
	@docker run --rm $(FRONTEND_DEV_IMAGE) npm test

dev-backend: ## Start db + backend with port 8000 published (for `npm run dev` in frontend/)
	$(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml up -d --build --wait db backend
	@echo "Backend on http://localhost:8000. Now run: cd frontend && npm install && npm run dev"
