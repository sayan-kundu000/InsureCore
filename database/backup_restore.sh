#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./database/backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/insurecore_${STAMP}.sql"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is required for PostgreSQL backup drill" >&2
  exit 1
fi

echo "[1/3] Creating PostgreSQL logical backup at ${BACKUP_FILE}..."
pg_dump "$DATABASE_URL" --clean --if-exists --no-owner > "$BACKUP_FILE"

echo "[2/3] Verifying backup file integrity..."
test -s "$BACKUP_FILE"
sha256sum "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"

echo "[3/3] Restoring into verification schema or target DB when RESTORE_TARGET_URL is set..."
if [ -n "${RESTORE_TARGET_URL:-}" ]; then
  psql "$RESTORE_TARGET_URL" -v ON_ERROR_STOP=1 -f "$BACKUP_FILE"
  psql "$RESTORE_TARGET_URL" -c "SELECT COUNT(*) AS policies FROM policies; SELECT COUNT(*) AS claims FROM claims;"
fi

echo "Backup and verification complete: ${BACKUP_FILE}"
