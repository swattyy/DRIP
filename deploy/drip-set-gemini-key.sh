#!/bin/sh
# Set the Gemini API key DRIP uses for photo tagging and value estimates.
# Usage: ssh -t <server> sudo drip-set-gemini-key
# The key is read without echo and never put on a command line. The script finds the newest Gemini
# Flash model the key can use, tests it (and web search), then saves the key and model to
# /etc/drip/drip.env and restarts the app. A key that doesn't work changes nothing.
set -eu
[ "$(id -u)" = 0 ] || { echo "run with sudo" >&2; exit 1; }
trap 'stty echo 2>/dev/null || true' EXIT INT TERM
stty -echo 2>/dev/null || true; printf 'Paste your Gemini API key (it will not show): '; read -r KEY; stty echo 2>/dev/null || true; echo
KEY=$(printf %s "$KEY" | tr -d '[:space:]')
[ -n "$KEY" ] || { echo "No key entered." >&2; exit 1; }

DRIP_GEMINI_KEY="$KEY" python3 - <<'PY'
import json, os, re, sys, urllib.error, urllib.request

KEY = os.environ["DRIP_GEMINI_KEY"]
BASE = "https://generativelanguage.googleapis.com/v1beta"
ENV = "/etc/drip/drip.env"

def call(path, body=None):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"x-goog-api-key": KEY, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {"error": {"message": str(e)}}

msg = lambda d: (d.get("error") or {}).get("message", "")[:300]

code, data = call("/models?pageSize=1000")
if code != 200:
    print(f"That key didn't work (HTTP {code}). Nothing was changed. Google said: {msg(data)}")
    sys.exit(1)

# Stable Flash models only (no preview/experimental builds), newest first, full Flash before Lite.
candidates = []
for m in data.get("models", []):
    name = m.get("name", "").split("/", 1)[-1]
    if "generateContent" not in m.get("supportedGenerationMethods", []):
        continue
    hit = re.fullmatch(r"gemini-(\d+(?:\.\d+)?)-flash(-lite)?", name)
    if hit:
        candidates.append((float(hit.group(1)), hit.group(2) is None, name))
candidates.sort(reverse=True)
if not candidates:
    print("The key works, but it can't use any Gemini Flash model. Nothing was changed.")
    sys.exit(1)

model = None
for _, _, name in candidates:
    code, data = call(f"/models/{name}:generateContent",
                      {"contents": [{"parts": [{"text": "Reply with OK"}]}], "generationConfig": {"maxOutputTokens": 512}})
    if code == 200:
        model = name
        break
    print(f"  {name}: not usable (HTTP {code}) {msg(data)[:120]}")
if not model:
    print("None of the Flash models worked with this key. Nothing was changed.")
    sys.exit(1)
print(f"OK: the key works with {model}, so photo tagging will work.")

code, data = call(f"/models/{model}:generateContent", {
    "contents": [{"parts": [{"text": "Current retail price of Nike Air Force 1 in USD? One short sentence."}]}],
    "tools": [{"google_search": {}}],
    "generationConfig": {"maxOutputTokens": 1024},
})
if code == 200:
    print("OK: web search works too, so value estimates will work.")
else:
    print(f"Note: web search isn't available on this key (HTTP {code}). Tagging works; value estimates will fail.")

lines = [l for l in open(ENV).read().splitlines()
         if not l.startswith(("GEMINI_API_KEY=", "GEMINI_MODEL=", "GEMINI_VALUE_MODEL="))]
lines += [f"GEMINI_API_KEY={KEY}", f"GEMINI_MODEL={model}"]
tmp = ENV + ".new"
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
os.write(fd, ("\n".join(lines) + "\n").encode())
os.close(fd)
os.replace(tmp, ENV)
PY
unset KEY
cd /opt/drip && docker compose up -d --force-recreate app >/dev/null 2>&1
echo "Saved. DRIP restarted with the new key."
