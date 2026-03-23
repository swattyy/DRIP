"""Background removal worker — keeps BiRefNet model loaded in memory.
Listens on stdin for JSON commands, writes JSON responses to stdout.
"""
import sys, json
from rembg import remove, new_session
from PIL import Image

session = new_session("birefnet-general")
print(json.dumps({"status": "ready"}), flush=True)

for line in sys.stdin:
    try:
        cmd = json.loads(line.strip())
        inp = cmd["input"]
        out = cmd["output"]
        img = Image.open(inp)
        result = remove(img, session=session)
        result.save(out)
        print(json.dumps({"status": "ok", "output": out}), flush=True)
    except Exception as e:
        print(json.dumps({"status": "error", "error": str(e)}), flush=True)
