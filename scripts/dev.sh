#!/bin/bash
# Start FonoSaaS dev environment: local Postgres 17 + LocalStack S3 + Next.js.
# Nothing here reaches real AWS or Supabase: every connection setting below is
# exported, and exported values win over .env / .env.local.
set -e

echo "Starting FonoSaaS dev environment..."

# Check Colima/Docker
if ! docker info > /dev/null 2>&1; then
  echo "Docker not running. Start Colima first: colima start"
  exit 1
fi

# --- LocalStack S3 -----------------------------------------------------------
# Pinned to the v3 community image: newer LocalStack images need an auth
# token (since 2026-03). S3 only; data lives in memory, so the seed re-uploads
# files after a container restart.
LOCALSTACK_NAME="fonosass-localstack"
LOCALSTACK_IMAGE="localstack/localstack:3"
if ! docker ps --format '{{.Names}}' | grep -qx "$LOCALSTACK_NAME"; then
  if docker ps -a --format '{{.Names}}' | grep -qx "$LOCALSTACK_NAME"; then
    echo "Starting LocalStack..."
    docker start "$LOCALSTACK_NAME" > /dev/null
  else
    echo "Creating LocalStack container..."
    docker run -d --name "$LOCALSTACK_NAME" -p 127.0.0.1:4566:4566 \
      -e SERVICES=s3 "$LOCALSTACK_IMAGE" > /dev/null
  fi
fi
for _ in $(seq 1 30); do
  if curl -s --connect-timeout 2 --max-time 3 http://localhost:4566/_localstack/health | grep -q '"s3": "\(running\|available\)"'; then
    break
  fi
  sleep 1
done
if ! curl -s --connect-timeout 2 --max-time 3 http://localhost:4566/_localstack/health | grep -q '"s3": "\(running\|available\)"'; then
  echo "LocalStack S3 did not become ready. Logs: docker logs $LOCALSTACK_NAME"
  exit 1
fi

export AWS_S3_ENDPOINT="http://localhost:4566"
export AWS_ACCESS_KEY_ID="test"
export AWS_SECRET_ACCESS_KEY="test"
export AWS_REGION="us-east-1"
# Same name as production on purpose: lib/blog-s3.ts hardcodes it.
export AWS_S3_BUCKET_NAME="fonosapp"

# --- Postgres ----------------------------------------------------------------
# Own container, same major version as production (Supabase: Postgres 17).
# Data lives in a named volume, so it survives container restarts and
# re-creation. Local dev credentials only.
PG_NAME="fonosass-postgres"
PG_IMAGE="postgres:17"
PG_PORT=5436
PG_VOLUME="fonosass-postgres-data"
if ! docker ps --format '{{.Names}}' | grep -qx "$PG_NAME"; then
  if docker ps -a --format '{{.Names}}' | grep -qx "$PG_NAME"; then
    echo "Starting Postgres..."
    docker start "$PG_NAME" > /dev/null
  else
    echo "Creating Postgres container ($PG_IMAGE)..."
    docker run -d --name "$PG_NAME" -p "127.0.0.1:$PG_PORT:5432" \
      -e POSTGRES_USER=fonosass -e POSTGRES_PASSWORD=fonosass_dev \
      -e POSTGRES_DB=fonosass \
      -v "$PG_VOLUME:/var/lib/postgresql/data" "$PG_IMAGE" > /dev/null
  fi
fi
for _ in $(seq 1 30); do
  if docker exec "$PG_NAME" pg_isready -U fonosass -d fonosass > /dev/null 2>&1; then
    break
  fi
  sleep 1
done
if ! docker exec "$PG_NAME" pg_isready -U fonosass -d fonosass > /dev/null 2>&1; then
  echo "Postgres did not become ready. Logs: docker logs $PG_NAME"
  exit 1
fi

# Apply migrations (same path as production; never db push, see .kiro/rules.md)
export DATABASE_URL="postgresql://fonosass:fonosass_dev@localhost:$PG_PORT/fonosass?schema=public"
export DIRECT_URL="$DATABASE_URL"
if ! npx prisma migrate deploy; then
  echo ""
  echo "Migrations failed on the local database (fonosass on :$PG_PORT)."
  echo "Rebuild it from the migrations (deletes all local data in fonosass):"
  echo "  DATABASE_URL=\"$DATABASE_URL\" DIRECT_URL=\"$DATABASE_URL\" npx prisma migrate reset"
  exit 1
fi
npx prisma generate

# --- Seed --------------------------------------------------------------------
# When the database is empty, or the bucket is (fresh LocalStack container).
ACTIVITY_COUNT=$(docker exec "$PG_NAME" psql -U fonosass -d fonosass -tA -c 'SELECT COUNT(*) FROM "Activity";' 2>/dev/null || echo "0")
BUCKET_HAS_FILES=$(curl -s --connect-timeout 2 --max-time 5 "$AWS_S3_ENDPOINT/$AWS_S3_BUCKET_NAME?list-type=2&max-keys=1" | grep -c "<Key>" || true)
if [ "$ACTIVITY_COUNT" = "0" ] || [ "$BUCKET_HAS_FILES" = "0" ]; then
  echo "Seeding (activities: $ACTIVITY_COUNT, bucket empty: $([ "$BUCKET_HAS_FILES" = "0" ] && echo yes || echo no))..."
  ./scripts/seed-dev.sh
else
  echo "Database has $ACTIVITY_COUNT activities; bucket has files"
fi

# Start Next.js
echo "Starting Next.js..."
exec next dev --turbopack
