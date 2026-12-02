#!/bin/sh
# Set the DRIP admin password. Prompts without echo; stores only the scrypt hash in /etc/drip/drip.env.
# Usage: sudo drip-set-password
set -eu
[ "$(id -u)" = 0 ] || { echo "run with sudo" >&2; exit 1; }
trap 'stty echo' EXIT INT TERM
stty -echo; printf 'New DRIP password (12+ chars): '; read -r P1; printf '\nAgain: '; read -r P2; stty echo; echo
[ "$P1" = "$P2" ] || { echo "passwords differ" >&2; exit 1; }
HASH=$(printf '%s' "$P1" | docker run --rm -i --network none drip-app:local node scripts/hash-password.js)
unset P1 P2
case "$HASH" in scrypt:*) ;; *) echo "hashing failed" >&2; exit 1;; esac
ENV=/etc/drip/drip.env
grep -v '^ADMIN_PASSWORD_HASH=' "$ENV" > "$ENV.new" || true
echo "ADMIN_PASSWORD_HASH=$HASH" >> "$ENV.new"
chmod 600 "$ENV.new"; mv "$ENV.new" "$ENV"
rm -f /etc/drip/admin-password.txt
cd /opt/drip && docker compose up -d app
echo "Password updated. Existing sessions stay valid until they expire."
