#!/usr/bin/env bash
# ==============================================================================
# Respaldo diario automático de bd_carga_horaria (retención 30 días)
# Programar en crontab (ej. 03:00 AM):
#   0 3 * * * /var/www/carga-horaria-cmds/scripts/backup-pg-carga-horaria.sh >> /var/log/backup-carga-horaria.log 2>&1
# ==============================================================================

set -euo pipefail

APP_DIR="/var/www/carga-horaria-cmds"
BACKUP_DIR="/var/backups/carga-horaria-cmds"
RETENTION_DAYS=30
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

mkdir -p "$BACKUP_DIR"

if [ ! -f "$APP_DIR/.env" ]; then
  echo "[ERROR] No se encontró $APP_DIR/.env"
  exit 1
fi

# Extraer DATABASE_URL sin el parámetro ?schema=public (que pg_dump no acepta)
RAW_URL=$(grep -E '^DATABASE_URL=' "$APP_DIR/.env" | head -n 1 | cut -d'=' -f2- | tr -d '"')
PG_URL="${RAW_URL%%\?*}"

OUT_FILE="${BACKUP_DIR}/bd_carga_horaria_${TIMESTAMP}.dump"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Iniciando respaldo en ${OUT_FILE}..."
pg_dump -Fc -f "$OUT_FILE" "$PG_URL"
chmod 600 "$OUT_FILE"

# Limpiar respaldos más antiguos que RETENTION_DAYS
find "$BACKUP_DIR" -type f -name "bd_carga_horaria_*.dump" -mtime "+${RETENTION_DAYS}" -delete

SIZE=$(du -h "$OUT_FILE" | cut -f1)
echo "[$(date '+%Y-%m-%d %H:%M:%S')] Respaldo completado OK (${SIZE})."
