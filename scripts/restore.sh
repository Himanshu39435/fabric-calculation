#!/bin/sh
# Replaces current data with a backup. Stop the app first.  DATABASE_URL=... sh scripts/restore.sh file.dump
set -eu
: "${DATABASE_URL:?Set DATABASE_URL}"
file="${1:?Give the backup file}"
printf 'This REPLACES all current data. Type YES to continue: '
read -r answer
[ "$answer" = "YES" ] || exit 1
pg_restore --clean --if-exists --no-owner --single-transaction -d "$DATABASE_URL" "$file"
echo "Restore complete."
