"""Background removal service (rembg, IS-Net by default), used by the app container.

POST /remove with the raw image bytes as the body -> returns a PNG cutout.
GET  /health -> {"status": "ready"} once the model is loaded.
Requests are handled one at a time so memory stays bounded.
"""
import io
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

import onnxruntime as ort
from PIL import Image, ImageOps
from rembg import new_session, remove

# Lower peak memory: rembg builds its own SessionOptions, so patch the defaults it gets.
_SessionOptions = ort.SessionOptions


def _lean_session_options():
    opts = _SessionOptions()
    opts.enable_cpu_mem_arena = False
    opts.enable_mem_pattern = False
    return opts


ort.SessionOptions = _lean_session_options

MODEL = os.environ.get("REMBG_MODEL", "isnet-general-use")
MAX_BYTES = 40 * 1024 * 1024
MAX_SIDE = int(os.environ.get("BG_MAX_SIDE", "3000"))

session = new_session(MODEL)
print(json.dumps({"status": "ready", "model": MODEL}), flush=True)


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, json.dumps({"status": "ready", "model": MODEL}).encode())
        else:
            self._send(404, b'{"error":"not found"}')

    def do_POST(self):
        if self.path != "/remove":
            return self._send(404, b'{"error":"not found"}')
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BYTES:
            return self._send(400, b'{"error":"bad size"}')
        try:
            img = ImageOps.exif_transpose(Image.open(io.BytesIO(self.rfile.read(length))))
            img.thumbnail((MAX_SIDE, MAX_SIDE))
            out = remove(img, session=session)
            buf = io.BytesIO()
            out.save(buf, format="PNG", optimize=True)
            self._send(200, buf.getvalue(), "image/png")
        except Exception as e:  # noqa: BLE001
            self._send(500, json.dumps({"error": str(e)[:300]}).encode())

    def log_message(self, fmt, *args):
        print("bg:", fmt % args, flush=True)


if __name__ == "__main__":
    HTTPServer(("0.0.0.0", int(os.environ.get("PORT", "8000"))), Handler).serve_forever()
