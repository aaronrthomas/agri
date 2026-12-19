#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: bash scripts/restore.sh <path-to-backup.dump> [path-to-uploads.tar.gz]"
  exit 1
fi

DUMP_FILE="$1"
UPLOADS_ARCHIVE="${2:-}"

if [ ! -f "$DUMP_FILE" ]; then
  echo "Error: Backup file not found: $DUMP_FILE"
  exit 1
fi

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
PG_USER="${PG_USER:-agri_admin}"
PG_DATABASE="${PG_DATABASE:-agri_rental_db}"

echo "Restoring local PostgreSQL database '${PG_DATABASE}' from '${DUMP_FILE}'..."
read -r -p "This will overwrite existing data in '${PG_DATABASE}'. Continue? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
  echo "Restore cancelled."
  exit 0
fi

PGPASSWORD="${PG_PASSWORD:-}" pg_restore \
  -h "$PG_HOST" \
  -p "$PG_PORT" \
  -U "$PG_USER" \
  -d "$PG_DATABASE" \
  --clean \
  --if-exists \
  --no-owner \
  -v \
  "$DUMP_FILE"

if [ -n "$UPLOADS_ARCHIVE" ] && [ -f "$UPLOADS_ARCHIVE" ]; then
  UPLOAD_DIR="${UPLOAD_DIR:-./uploads}"
  tar -xzf "$UPLOADS_ARCHIVE" -C "$(dirname "$UPLOAD_DIR")"
  echo "Restored uploads archive from: ${UPLOADS_ARCHIVE}"
fi

echo "Restore completed successfully."
