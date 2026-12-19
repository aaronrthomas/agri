#!/usr/bin/env bash
set -euo pipefail

PSQL_BIN="${PSQL_BIN:-/Library/PostgreSQL/19/bin/psql}"
if ! command -v "$PSQL_BIN" >/dev/null 2>&1; then
  PSQL_BIN="$(command -v psql || true)"
fi

if [ -z "$PSQL_BIN" ]; then
  echo "Error: psql not found. Set PSQL_BIN=/path/to/psql and try again."
  exit 1
fi

PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
APP_USER="agri_admin"
APP_DB="agri_rental_db"

read -r -s -p "Enter your PostgreSQL 'postgres' superuser password: " PG_SUPER_PASS
echo ""

read -r -s -p "Enter a password to set for '${APP_USER}' (default: change_me_strong_password): " APP_PASS
echo ""
APP_PASS="${APP_PASS:-change_me_strong_password}"

export PGPASSWORD="$PG_SUPER_PASS"

echo "1) Creating/updating role '${APP_USER}'..."
"$PSQL_BIN" -U postgres -h "$PG_HOST" -p "$PG_PORT" -d postgres -v ON_ERROR_STOP=1 -c \
  "DO \$\$ BEGIN
     IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP_USER}') THEN
       CREATE USER ${APP_USER} WITH PASSWORD '${APP_PASS}';
     ELSE
       ALTER USER ${APP_USER} WITH PASSWORD '${APP_PASS}';
     END IF;
   END \$\$;"

echo "2) Creating database '${APP_DB}' if needed..."
DB_EXISTS=$("$PSQL_BIN" -U postgres -h "$PG_HOST" -p "$PG_PORT" -d postgres -tAc \
  "SELECT 1 FROM pg_database WHERE datname = '${APP_DB}'")
if [ "$DB_EXISTS" != "1" ]; then
  "$PSQL_BIN" -U postgres -h "$PG_HOST" -p "$PG_PORT" -d postgres -v ON_ERROR_STOP=1 -c \
    "CREATE DATABASE ${APP_DB} OWNER ${APP_USER};"
fi

echo "3) Enabling required extensions (pgcrypto, btree_gist)..."
"$PSQL_BIN" -U postgres -h "$PG_HOST" -p "$PG_PORT" -d "$APP_DB" -v ON_ERROR_STOP=1 -c \
  "CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE EXTENSION IF NOT EXISTS btree_gist;"

unset PGPASSWORD

echo "4) Updating .env with '${APP_USER}' credentials..."
if [ ! -f .env ]; then
  cp .env.example .env
fi

node -e '
const fs = require("fs");
const pass = process.argv[1];
const encoded = encodeURIComponent(pass);
let envText = fs.readFileSync(".env", "utf8");
envText = envText.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL="postgresql://agri_admin:${encoded}@localhost:5432/agri_rental_db?schema=public"`);
envText = envText.replace(/^PG_USER=.*$/m, "PG_USER=agri_admin");
envText = envText.replace(/^PG_PASSWORD=.*$/m, `PG_PASSWORD=${pass}`);
envText = envText.replace(/^PG_DATABASE=.*$/m, "PG_DATABASE=agri_rental_db");
fs.writeFileSync(".env", envText);
' "$APP_PASS"

echo "5) Running migrations and seed..."
npm run db:setup

echo "Setup complete! Start the server with: npm run dev"
