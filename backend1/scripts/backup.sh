#!/usr/bin/env bash
set -euo pipefail

# Load .env if present
if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
PG_USER="${PG_USER:-agri_admin}"
PG_DATABASE="${PG_DATABASE:-agri_rental_db}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/${PG_DATABASE}_${TIMESTAMP}.dump"
UPLOADS_BACKUP="${BACKUP_DIR}/uploads_${TIMESTAMP}.tar.gz"

echo "Starting local PostgreSQL backup for ${PG_DATABASE}..."
PGPASSWORD="${PG_PASSWORD:-}" pg_dump \
  -h "$PG_HOST" \
  -p "$PG_PORT" \
  -U "$PG_USER" \
  -F c \
  -b \
  -v \
  -f "$BACKUP_FILE" \
  "$PG_DATABASE"

echo "Database backup saved to: ${BACKUP_FILE}"

# Also archive local uploaded photographs/receipts/PDFs
UPLOAD_DIR="${UPLOAD_DIR:-./uploads}"
if [ -d "$UPLOAD_DIR" ]; then
  tar -czf "$UPLOADS_BACKUP" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
  echo "Uploads archive saved to: ${UPLOADS_BACKUP}"
fi

# Retention cleanup
find "$BACKUP_DIR" -type f \( -name "*.dump" -o -name "uploads_*.tar.gz" \) -mtime +"$RETENTION_DAYS" -delete
echo "Backup completed successfully (retained last ${RETENTION_DAYS} days)."
