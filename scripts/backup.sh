#!/bin/sh
# Manual or cron backup for installs without Docker:  DATABASE_URL=... sh scripts/backup.sh
set -eu
: "${DATABASE_URL:?Set DATABASE_URL}"
umask 077
dir="${BACKUP_DIR:-./backups}"
mkdir -p "$dir"
file="$dir/pantcalc-$(date +%Y%m%d-%H%M%S).dump"
pg_dump -Fc -d "$DATABASE_URL" -f "$file.tmp"
mv "$file.tmp" "$file"
find "$dir" -name 'pantcalc-*.dump' -mtime +14 -delete
echo "Backup saved: $file"
