#!/bin/sh
# Dump the DRIP database to the NAS share and keep the newest 14 dumps.
set -eu
DEST=/mnt/nas-drip/db-backups
[ -f /mnt/nas-drip/.drip-nas-share ] || { echo "NAS share not mounted" >&2; exit 1; }
mkdir -p "$DEST"
STAMP=$(date -u +%Y%m%d-%H%M%S)
TMP="$DEST/.drip-$STAMP.dump.part"
cd /opt/drip
docker compose exec -T db pg_dump -U drip -d drip -Fc > "$TMP"
[ -s "$TMP" ] || { rm -f "$TMP"; echo "empty dump" >&2; exit 1; }
mv "$TMP" "$DEST/drip-$STAMP.dump"
ls -1t "$DEST"/drip-*.dump | tail -n +15 | while read -r old; do rm -f "$old"; done
echo "backup ok: drip-$STAMP.dump ($(stat -c %s "$DEST/drip-$STAMP.dump") bytes)"
