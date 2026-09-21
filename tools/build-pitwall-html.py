"""Convert Stitch template body to static HTML with element IDs for live telemetry."""
import re
from pathlib import Path

raw = Path(r"C:\Users\mathi\Desktop\BachelorProject\Frontend\tools\pitwall-body-raw.html").read_text(encoding="utf-8")

# Replace glow template with CSS variable
raw = raw.replace("{{glow}}", "var(--pw-glow, #18d35a)")

# Simple scalar bindings -> span ids
scalar_map = {
    "{{ teamName }}": '<span id="pwTeamName">—</span>',
    "{{ raceName }}": '<span id="pwRaceName">—</span>',
    "{{ flagLabel }}": '<span id="pwFlagLabel">GREEN</span>',
    "{{ sessionLabel }}": '<span id="pwSessionLabel">SESSION</span>',
    "{{ clock }}": '<span id="pwClock">00:00.000</span>',
    "{{ lap }}": '<span id="pwLap">— / —</span>',
    "{{ playerNum }}": '<span id="pwPlayerNum">—</span>',
    "{{ speed }}": '<span id="pwSpeed">0</span>',
    "{{ gear }}": '<span id="pwGear">N</span>',
    "{{ rpm }}": '<span id="pwRpm">0</span>',
    "{{ throttle }}": '<span id="pwThrottleText">0%</span>',
    "{{ brake }}": '<span id="pwBrakeText">0%</span>',
    "{{ steerDeg }}": '<span id="pwSteerDeg">0</span>',
    "{{ compLetter }}": '<span id="pwCompLetter">M</span>',
    "{{ compName }}": '<span id="pwCompName">Medium</span>',
    "{{ stintAge }}": '<span id="pwStintAge">0</span>',
    "{{ ers }}": '<span id="pwErsPct">0</span>',
    "{{ fuel }}": '<span id="pwFuelKg">0.0</span>',
    "{{ fuelLaps }}": '<span id="pwFuelLaps">0.0</span>',
    "{{ fuelDelta }}": '<span id="pwFuelDelta">—</span>',
}
for k, v in scalar_map.items():
    raw = raw.replace(k, v)

# Percent bars / transforms
raw = raw.replace("width:{{rpmPct}}", 'width:0%" id="pwRpmBar" style="width:0%')
raw = raw.replace("height:{{throttlePct}}", 'height:0%" id="pwThrottleBar" style="height:0%')
raw = raw.replace("height:{{brakePct}}", 'height:0%" id="pwBrakeBar" style="height:0%')
raw = raw.replace("width:{{ ersPct }}", 'width:0%" id="pwErsBar" style="width:0%')
raw = raw.replace("width:{{ fuelPct }}", 'width:0%" id="pwFuelBar" style="width:0%')
raw = raw.replace("background:{{ compColor }}", 'background:#ffd23f" id="pwCompBadge" style="background:#ffd23f')
raw = raw.replace('transform="{{ steerTransform }}"', 'id="pwSteerLine" transform="rotate(0 85 88)"')

# DRS blocks
raw = re.sub(
    r"<sc-if value=\"\{\{ drs \}\}\"[\s\S]*?</sc-if>\s*<sc-if value=\"\{\{ drsOff \}\}\"[\s\S]*?</sc-if>",
    """<div id="pwDrsActive" hidden style="display:none;align-items:center;justify-content:center;gap:10px;padding:8px;background:rgba(24,211,90,0.12);border:1px solid #18d35a;animation:drsblink 0.9s ease-in-out infinite;">
              <span style="font-family:'Chakra Petch',sans-serif;font-weight:700;letter-spacing:4px;color:#18d35a;font-size:15px;">DRS ACTIVE</span>
            </div>
            <div id="pwDrsInactive" style="display:flex;align-items:center;justify-content:center;gap:10px;padding:8px;background:#111316;border:1px solid #23272d;">
              <span style="font-family:'Chakra Petch',sans-serif;font-weight:600;letter-spacing:4px;color:#565b61;font-size:15px;">DRS INACTIVE</span>
            </div>""",
    raw,
    count=1,
)

# Tyre mini diagram - static 4 corners
raw = re.sub(
    r"<sc-for list=\"\{\{ tyres \}\}\"[\s\S]*?</sc-for>",
    """<rect id="pwTyreFl" x="8" y="36" width="20" height="30" rx="3" fill="#18d35a" opacity="0.9"></rect>
              <text id="pwTyreFlTemp" x="18" y="56" text-anchor="middle" font-family="JetBrains Mono" font-size="11" font-weight="700" fill="#0a0b0d">0</text>
              <text x="18" y="78" text-anchor="middle" font-family="JetBrains Mono" font-size="8" fill="#6b7077">FL</text>
              <rect id="pwTyreFr" x="142" y="36" width="20" height="30" rx="3" fill="#18d35a" opacity="0.9"></rect>
              <text id="pwTyreFrTemp" x="152" y="56" text-anchor="middle" font-family="JetBrains Mono" font-size="11" font-weight="700" fill="#0a0b0d">0</text>
              <text x="152" y="78" text-anchor="middle" font-family="JetBrains Mono" font-size="8" fill="#6b7077">FR</text>
              <rect id="pwTyreRl" x="8" y="96" width="20" height="30" rx="3" fill="#18d35a" opacity="0.9"></rect>
              <text id="pwTyreRlTemp" x="18" y="116" text-anchor="middle" font-family="JetBrains Mono" font-size="11" font-weight="700" fill="#0a0b0d">0</text>
              <text x="18" y="138" text-anchor="middle" font-family="JetBrains Mono" font-size="8" fill="#6b7077">RL</text>
              <rect id="pwTyreRr" x="142" y="96" width="20" height="30" rx="3" fill="#18d35a" opacity="0.9"></rect>
              <text id="pwTyreRrTemp" x="152" y="116" text-anchor="middle" font-family="JetBrains Mono" font-size="11" font-weight="700" fill="#0a0b0d">0</text>
              <text x="152" y="138" text-anchor="middle" font-family="JetBrains Mono" font-size="8" fill="#6b7077">RR</text>""",
    raw,
    count=1,
)

# Track map - canvas + dots group
raw = re.sub(
    r'<svg viewBox="0 0 1000 600"[\s\S]*?</svg>',
    """<div style="position:relative;width:100%;height:100%;min-height:280px;">
            <canvas id="pwTrackMap" style="width:100%;height:100%;display:block;"></canvas>
            <svg id="pwTrackDots" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></svg>
          </div>""",
    raw,
    count=1,
)

# Order board
raw = re.sub(
    r"<sc-for list=\"\{\{ board \}\}\"[\s\S]*?</sc-for>",
    '<div id="pwOrderList"></div>',
    raw,
    count=1,
)

# Chat - static placeholder
raw = re.sub(
    r'<div ref="\{\{ setChat \}\}"[\s\S]*?</div>\s*<div style="padding:8px 14px 12px',
    '<div id="pwChat" style="flex:1;overflow:auto;padding:4px 14px 8px;display:flex;flex-direction:column;gap:8px;min-height:0;"><p style="color:#565b61;font-size:12px;">Live telemetry connected — team radio UI coming soon.</p></div>\n          <div style="padding:8px 14px 12px',
    raw,
    count=1,
)
raw = raw.replace('value="{{ draft }}" oninput="{{ onDraft }}" onkeydown="{{ onKey }}"', 'disabled')
raw = raw.replace('onclick="{{ toggleMic }}"', 'disabled')
raw = raw.replace('onclick="{{ sendMsg }}"', 'disabled')
raw = raw.replace("background:{{ micBg }}", "background:#111316")
raw = raw.replace("fill=\"{{ micColor }}\"", 'fill="#565b61"')

# Car schematic zone colors
for corner in ("fl", "fr", "rl", "rr", "fw", "rw", "floor"):
    raw = raw.replace(f"{{{{ z.{corner} }}}}", f"var(--pw-zone-{corner}, #18d35a)")

# Damage grid
raw = re.sub(
    r"<sc-for list=\"\{\{ damage \}\}\"[\s\S]*?</sc-for>",
    """<div style="background:#111316;border:1px solid #1c2026;padding:6px 9px;display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:9px;letter-spacing:1px;color:#8a9098;">FW</span><span id="pwDmgFw" style="font-size:11px;font-weight:700;color:#18d35a;">OK</span>
            </div>
            <div style="background:#111316;border:1px solid #1c2026;padding:6px 9px;display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:9px;letter-spacing:1px;color:#8a9098;">RW</span><span id="pwDmgRw" style="font-size:11px;font-weight:700;color:#18d35a;">OK</span>
            </div>
            <div style="background:#111316;border:1px solid #1c2026;padding:6px 9px;display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:9px;letter-spacing:1px;color:#8a9098;">ENG</span><span id="pwDmgEng" style="font-size:11px;font-weight:700;color:#18d35a;">OK</span>
            </div>
            <div style="background:#111316;border:1px solid #1c2026;padding:6px 9px;display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:9px;letter-spacing:1px;color:#8a9098;">GBX</span><span id="pwDmgGbx" style="font-size:11px;font-weight:700;color:#18d35a;">OK</span>
            </div>""",
    raw,
    count=1,
)

# Engine modes
raw = re.sub(
    r"<sc-for list=\"\{\{ modes \}\}\"[\s\S]*?</sc-for>",
    """<button id="pwModeOff" type="button" style="padding:9px 0;border:1px solid #23272d;background:#111316;color:#565b61;font-family:'Chakra Petch',sans-serif;font-weight:600;letter-spacing:1px;font-size:11px;">OFF</button>
              <button id="pwModeBal" type="button" style="padding:9px 0;border:1px solid #23272d;background:#111316;color:#565b61;font-family:'Chakra Petch',sans-serif;font-weight:600;letter-spacing:1px;font-size:11px;">BAL</button>
              <button id="pwModeOvt" type="button" style="padding:9px 0;border:1px solid #23272d;background:#111316;color:#565b61;font-family:'Chakra Petch',sans-serif;font-weight:600;letter-spacing:1px;font-size:11px;">OVT</button>""",
    raw,
    count=1,
)

# Remove any leftover template tags
raw = re.sub(r"\{\{[^}]+\}\}", "—", raw)
raw = re.sub(r"<sc-[^>]+>", "", raw)
raw = re.sub(r"</sc-[^>]+>", "", raw)

html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>F1 Pit Wall Dashboard</title>
  <link rel="stylesheet" href="pitwall.css" />
  <style>
    @font-face {{ font-family: 'Chakra Petch'; font-weight: 400; font-display: swap; src: url('_bundle_assets/0f8f5904-9fed-487d-b981-100b43756dd2.woff2') format('woff2'); }}
    @font-face {{ font-family: 'Chakra Petch'; font-weight: 600; font-display: swap; src: url('_bundle_assets/4573e759-13a7-4ee0-972e-505825404234.woff2') format('woff2'); }}
    @font-face {{ font-family: 'Chakra Petch'; font-weight: 700; font-display: swap; src: url('_bundle_assets/5e8c785a-799a-4ab8-8058-7cad78469a5c.woff2') format('woff2'); }}
    @font-face {{ font-family: 'JetBrains Mono'; font-weight: 400; font-display: swap; src: url('_bundle_assets/06a8d57c-946e-43b1-ac57-f27f83cb2da0.woff2') format('woff2'); }}
    .pw-topnav {{
      position: fixed; top: 0; left: 0; right: 0; z-index: 50;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 8px 14px; background: rgba(8,9,10,0.92); border-bottom: 1px solid #1c2026;
      font-family: 'Chakra Petch', sans-serif; font-size: 12px;
    }}
    .pw-topnav nav {{ display: flex; gap: 8px; flex-wrap: wrap; }}
    .pw-topnav a {{
      color: #9aa0a7; text-decoration: none; padding: 6px 10px; border-radius: 6px; border: 1px solid transparent;
    }}
    .pw-topnav a:hover {{ color: #e8eaed; background: #15171a; }}
    .pw-topnav a.active {{ color: #e8eaed; border-color: #ff1e2d; background: rgba(255,30,45,0.08); }}
    #pwStatus {{
      font-size: 11px; color: #565b61; letter-spacing: 1px;
    }}
    #pwStatus.live {{ color: #18d35a; }}
    #pwStatus.waiting {{ color: #ffd23f; }}
    #pwStatus.error {{ color: #ff1e2d; }}
    body {{ margin: 0; }}
    .pw-shell {{ padding-top: 42px; }}
  </style>
</head>
<body>
  <header class="pw-topnav">
    <strong>PIT WALL</strong>
    <nav>
      <a href="../index.html">Classic live</a>
      <a href="index.html" class="active" aria-current="page">Pit wall</a>
      <a href="../analytics/">Analytics</a>
    </nav>
    <span id="pwStatus">Connecting…</span>
  </header>
  <div class="pw-shell">
{raw}
  </div>
  <script src="pitwall.js"></script>
</body>
</html>
"""

out = Path(r"C:\Users\mathi\Desktop\BachelorProject\Frontend\pitwall\index.html")
out.write_text(html, encoding="utf-8")
print("wrote", out, "bytes", out.stat().st_size)
