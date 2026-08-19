import json, re
from pathlib import Path
c = Path(r"s:\Download\F1 Pit Wall Dashboard.html").read_text(encoding="utf-8")
t = json.loads(re.search(r'<script type="__bundler/template">([\s\S]*?)</script>', c).group(1))
s = re.search(r"<style>([\s\S]*?)</style>", t).group(1)
Path(r"C:\Users\mathi\Desktop\BachelorProject\Frontend\pitwall\pitwall.css").write_text(s, encoding="utf-8")
print("wrote css", len(s))
