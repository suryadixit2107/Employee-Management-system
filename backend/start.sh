#!/bin/sh
# Entry point of the backend container.
# 1. apply database migrations  2. load seed data  3. start the API
set -e

echo "==> Running database migrations"
alembic upgrade head

echo "==> Loading seed data (skipped if data already exists)"
python -m app.seed

echo "==> Starting API on port 8000"
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="*"
