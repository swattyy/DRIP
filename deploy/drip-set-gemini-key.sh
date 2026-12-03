#!/bin/sh
# Set the Gemini API key DRIP uses for photo tagging and value estimates.
# Usage: ssh -t server sudo drip-set-gemini-key
# The key is read without echo, never put on a command line, tested, then saved to /etc/drip/drip.env.
set -eu
[ "$(id -u)" = 0 ] || { echo "run with sudo" >&2; exit 1; }
trap 'stty echo 2>/dev/null; rm -f "${TMP:-}"' EXIT INT TERM
stty -echo 2>/dev/null || true; printf 'Paste your Gemini API key (it will not show): '; read -r KEY; stty echo 2>/dev/null || true; echo
KEY=$(printf %s "$KEY" | tr -d '[:space:]')
[ -n "$KEY" ] || { echo "No key entered." >&2; exit 1; }

API=https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent
TMP=$(mktemp)
call() { # body -> HTTP status; the key goes to curl on stdin, not in its arguments
  printf 'header = "x-goog-api-key: %s"\nheader = "Content-Type: application/json"\n' "$KEY" \
    | curl -s -m 60 -o "$TMP" -w '%{http_code}' -K - -d "$1" "$API"
}

code=$(call '{"contents":[{"parts":[{"text":"Reply with OK"}]}],"generationConfig":{"maxOutputTokens":5,"thinkingConfig":{"thinkingBudget":0}}}')
if [ "$code" != 200 ]; then
  echo "That key didn't work (HTTP $code). Nothing was changed. Google said:"
  head -c 400 "$TMP"; echo
  exit 1
fi
echo "OK: the key works, so photo tagging will work."

code=$(call '{"contents":[{"parts":[{"text":"Current retail price of Nike Air Force 1 in USD? One short sentence."}]}],"tools":[{"google_search":{}}],"generationConfig":{"maxOutputTokens":60,"thinkingConfig":{"thinkingBudget":0}}}')
if [ "$code" = 200 ]; then
  echo "OK: web search works too, so value estimates will work."
else
  echo "Note: web search isn't available on this key (HTTP $code). Tagging works; value estimates will fail."
fi

ENV=/etc/drip/drip.env
umask 077
grep -v '^GEMINI_API_KEY=' "$ENV" > "$ENV.new" || true
echo "GEMINI_API_KEY=$KEY" >> "$ENV.new"
chmod 600 "$ENV.new"
mv "$ENV.new" "$ENV"
unset KEY
cd /opt/drip && docker compose up -d --force-recreate app >/dev/null 2>&1
echo "Saved. DRIP restarted with the new key."
