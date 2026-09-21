import json
import re
from pathlib import Path

path = Path(r"s:\Download\F1 Pit Wall Dashboard.html")
content = path.read_text(encoding="utf-8")
manifest = json.loads(re.search(r'<script type="__bundler/manifest">([\s\S]*?)</script>', content).group(1))
template = json.loads(re.search(r'<script type="__bundler/template">([\s\S]*?)</script>', content).group(1))

out_dir = Path(r"C:\Users\mathi\Desktop\BachelorProject\Frontend\pitwall\_bundle_assets")
out_dir.mkdir(parents=True, exist_ok=True)

import base64, gzip

for uuid, entry in manifest.items():
    raw = base64.b64decode(entry["data"])
    if entry.get("compressed"):
        raw = gzip.decompress(raw)
    ext = {
        "text/javascript": ".js",
        "text/css": ".css",
        "font/woff2": ".woff2",
        "image/png": ".png",
        "image/svg+xml": ".svg",
    }.get(entry["mime"], ".bin")
    (out_dir / f"{uuid}{ext}").write_bytes(raw)

# extract inline styles block
style_match = re.search(r"<style>([\s\S]*?)</style>", template)
styles = style_match.group(1) if style_match else ""

# body between x-dc tags - get main content after helmet
body_match = re.search(r"</helmet>\s*([\s\S]*?)</x-dc>", template)
body = body_match.group(1) if body_match else template

# save raw body for manual review
Path(r"C:\Users\mathi\Desktop\BachelorProject\Frontend\tools\pitwall-body-raw.html").write_text(body, encoding="utf-8")
print("assets", len(manifest), "body len", len(body), "styles len", len(styles))
