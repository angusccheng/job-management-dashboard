# Job Management Dashboard: developer commands.
# Host requirements: make, docker, docker compose v2, bash. Nothing else.

SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE       ?= docker compose
APP_PORT      ?= 3000
TEST_PROJECT  ?= jobdash-test
TEST_PORT     ?= 3100
UNIT_PROJECT  ?= jobdash-unit

# Main stack (make up / stop / clean)
DC      := FRONTEND_PORT=$(APP_PORT) $(COMPOSE) -f docker-compose.yml
# Isolated stack for E2E runs: own project name, own volume -> fresh DB every run.
# The tests reach it inside Docker, so it publishes no fixed port (0 = any free one) and a
# busy port can't fail make test. KEEP_STACK=1 publishes TEST_PORT, to look at it afterwards.
TEST_HOST_PORT := $(if $(filter 1,$(KEEP_STACK)),$(TEST_PORT),0)
DC_TEST := FRONTEND_PORT=$(TEST_HOST_PORT) $(COMPOSE) -f docker-compose.yml -p $(TEST_PROJECT) --profile test
# Isolated stack for backend unit tests
DC_UNIT := $(COMPOSE) -f docker-compose.yml -p $(UNIT_PROJECT)

BASE_IMAGES := postgres:17-alpine python:3.13-slim node:22-alpine node:22-bookworm nginx:stable-alpine

.PHONY: help build up test stop clean logs ps pull test-backend dev-backend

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

test: ## Run Playwright E2E tests against a fresh, isolated stack (KEEP_STACK=1 to keep it up)
	@set -uo pipefail; \
	cleanup() { \
	  if [ "$${KEEP_STACK:-0}" = "1" ]; then \
	    echo "KEEP_STACK=1: test stack left running on http://localhost:$(TEST_PORT)"; \
	  else \
	    $(DC_TEST) down -v --remove-orphans >/dev/null 2>&1 || true; \
	  fi; \
	}; \
	trap cleanup EXIT; \
	echo "==> Building images"; \
	$(DC_TEST) build || exit 1; \
	echo "==> Starting a fresh test stack"; \
	$(DC_TEST) down -v --remove-orphans >/dev/null 2>&1 || true; \
	if ! $(DC_TEST) up -d --wait db backend frontend; then \
	  echo "!! Stack failed to become healthy. Logs:"; \
	  $(DC_TEST) logs --no-color --tail=200; \
	  exit 1; \
	fi; \
	echo "==> Running Playwright E2E tests"; \
	if ! $(DC_TEST) run --rm e2e; then \
	  echo "!! E2E tests failed. Recent service logs:"; \
	  $(DC_TEST) logs --no-color --tail=100 backend frontend; \
	  exit 1; \
	fi; \
	echo "==> All E2E tests passed"

stop: ## Stop the running containers (data is kept)
	$(DC) --profile test stop

clean: ## Remove containers, volumes, networks and locally built images (main + test stacks)
	-$(DC) --profile test down -v --remove-orphans --rmi local
	-$(DC_TEST) down -v --remove-orphans --rmi local
	-$(DC_UNIT) down -v --remove-orphans --rmi local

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

dev-backend: ## Start db + backend with port 8000 published (for `npm run dev` in frontend/)
	$(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml up -d --build --wait db backend
	@echo "Backend on http://localhost:8000. Now run: cd frontend && npm install && npm run dev"
