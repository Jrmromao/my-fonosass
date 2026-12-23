#!/bin/bash
# Seed the LOCAL FonoSaaS dev database (fonosass on :5436, scripts/dev.sh) and, when
# AWS_S3_ENDPOINT is set, the LocalStack bucket. Idempotent. Logic: seed-dev.ts
#
# Optional admin account: set these in .env.local (never commit them).
# The row is linked to your Clerk dev user, so you sign in as ADMIN.
#   DEV_ADMIN_CLERK_USER_ID=user_...
#   DEV_ADMIN_EMAIL=you@example.com
#   DEV_ADMIN_NAME="Seu Nome"
# Without them, activities are owned by a fake seed author and your account
# is created as a normal USER on first sign-in.
set -e

LOCAL_URL="postgresql://fonosass:fonosass_dev@localhost:5436/fonosass?schema=public"
export DATABASE_URL="${DATABASE_URL:-$LOCAL_URL}"
export DIRECT_URL="${DIRECT_URL:-$DATABASE_URL}"

# Never seed a remote database (.env points at Supabase).
case "$DATABASE_URL" in
  *@localhost:*|*@127.0.0.1:*) ;;
  *)
    echo "Refusing to seed: DATABASE_URL is not a local database."
    exit 1
    ;;
esac

# Load only the DEV_ADMIN_* variables from .env.local, if present.
if [ -f .env.local ]; then
  set -a
  # shellcheck disable=SC1090
  source <(grep -E '^DEV_ADMIN_[A-Z_]+=' .env.local)
  set +a
fi

echo "Seeding FonoSaaS dev database..."
npx tsx scripts/seed-dev.ts
echo "Done!"
