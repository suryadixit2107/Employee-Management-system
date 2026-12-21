#!/bin/sh
# Entry point of the backend container.
# 1. apply database migrations  2. load seed data  3. start the API
set -e

# on Render the public address is given in RENDER_EXTERNAL_URL (used in reset links)
if [ -z "$APP_BASE_URL" ] && [ -n "$RENDER_EXTERNAL_URL" ]; then
  export APP_BASE_URL="$RENDER_EXTERNAL_URL"
fi

echo "==> Running database migrations"
alembic upgrade head

echo "==> Loading seed data (skipped if data already exists)"
python -m app.seed

echo "==> Starting API on port ${PORT:-8000}"
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*"
