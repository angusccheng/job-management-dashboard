#!/bin/sh
# Apply migrations, then hand off to the container command (gunicorn by default,
# or e.g. `python manage.py test` when run via `make test-backend`).
set -e

python manage.py migrate --noinput

exec "$@"
