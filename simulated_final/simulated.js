import { RaceCar3D, WEAR_GRADIENT, DAMAGE_GRADIENT, COMPOUND_HEX, gradientCss } from "./car3d.js?v=46";
import { PitStrategyCard, fixtureFromUrl } from "./pit-strategy.js?v=4";

const API = "http://localhost:8000";
const WS_URL = "ws://localhost:8000/ws";
const GLB_URL = "../3dModel/fia_f1_2026_car_opt.glb";
const TRACK_GLB_URL = "../3dModel/monza_serraglio.glb?v=5";
const LOGOS = "../assets/logos/";
const TYRES = "../Tyres_type/";
const DEMO_TRACK = "Melbourne";
const RPM_MAX = 13500;
const TRACE_SECONDS = 30;
const ERS_STORE_J = 4_000_000;

const $ = (id) => document.getElementById(id);
// Writing an unchanged value still invalidates layout, so every per-frame DOM write goes through these.
const setText = (el, v) => {
  if (!el) return;
  const s = String(v);
  if (el.textContent !== s) el.textContent = s;
};
const setHtml = (el, html) => {
  if (el && el._html !== html) {
    el._html = html;
    el.innerHTML = html;
  }
};
const setClass = (el, c) => {
  if (el && el.className !== c) el.className = c;
};

// ─── Static reference data ─────────────────────────────────────────────────
// F1 25/26 team ids; 476–486 are the '26 liveries (F1 26 spec appendix).
const TEAMS = {
  0: { name: "Mercedes", color: "#27F4D2", logo: "mercedes.svg" },
  1: { name: "Ferrari", color: "#E8002D", logo: "ferrari.svg" },
  2: { name: "Red Bull Racing", color: "#3671C6", logo: "redbull.png?v=2" },
  3: { name: "Williams", color: "#64C4FF", logo: "williams.png?v=2" },
  4: { name: "Aston Martin", color: "#229971", logo: "astonmartin.svg?v=2" },
  5: { name: "Alpine", color: "#0093CC", logo: "alpine.png" },
  6: { name: "Racing Bulls", color: "#6692FF", logo: "racingbulls.png" },
  7: { name: "Haas", color: "#B6BABD", logo: "haas.png" },
  8: { name: "McLaren", color: "#FF8000", logo: "mclaren.svg?v=2" },
  9: { name: "Sauber", color: "#52E252", logo: "sauber.png" },
  485: { name: "Audi", color: "#F50537", logo: "audi.svg?v=2" },
  486: { name: "Cadillac", color: "#C9CED6", logo: "cadillac.svg?v=2" },
};
for (let i = 0; i <= 8; i += 1) TEAMS[476 + i] = TEAMS[i];
const UNKNOWN_TEAM = { name: "—", color: "#6b7280", badge: "F1" };
const teamOf = (id) => TEAMS[Number(id)] || UNKNOWN_TEAM;

const SESSION_TYPES = {
  1: "Practice 1", 2: "Practice 2", 3: "Practice 3", 4: "Short practice",
  5: "Qualifying 1", 6: "Qualifying 2", 7: "Qualifying 3", 8: "Short quali", 9: "One-shot quali",
  10: "Sprint shootout 1", 11: "Sprint shootout 2", 12: "Sprint shootout 3",
  13: "Short shootout", 14: "One-shot shootout", 15: "Race", 16: "Race 2", 17: "Race 3", 18: "Time trial",
};
const WEATHER = ["Clear", "Light cloud", "Overcast", "Light rain", "Heavy rain", "Storm"];
const ERS_MODES = ["ERS OFF", "ERS MEDIUM", "ERS HOTLAP", "ERS OVERTAKE"];
const COMPOUNDS = {
  16: { name: "Soft", img: "Soft.png" },
  17: { name: "Medium", img: "Medium.png" },
  18: { name: "Hard", img: "Hard.png" },
  7: { name: "Intermediate", img: "Intermediate.png" },
  8: { name: "Wet", img: "Wet.png" },
};

const COMPOUND_CSS = Object.fromEntries(Object.entries(COMPOUND_HEX).map(([k, hex]) => [k, `#${hex.toString(16).padStart(6, "0")}`]));

// ─── Helpers ───────────────────────────────────────────────────────────────
function fmtLap(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "—:——.———";
  const m = Math.floor(n / 60000);
  const s = Math.floor((n % 60000) / 1000);
  return `${m}:${String(s).padStart(2, "0")}.${String(Math.floor(n % 1000)).padStart(3, "0")}`;
}
function fmtSector(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return n >= 60000 ? fmtLap(n) : (n / 1000).toFixed(3);
}
function fmtGap(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return `+${(n / 1000).toFixed(3)}`;
}
function fmtClock(sec) {
  const n = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
function driverCode(name) {
  const clean = String(name || "").trim();
  if (!clean) return "—";
  const last = clean.split(/\s+/).pop();
  return last.slice(0, 3).toUpperCase();
}
function slugify(name) {
  return String(name || "").toLowerCase().replace(/[()]/g, "").trim().replace(/\s+/g, "_");
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function logoHtml(team, cls = "") {
  const key = String(team.logo || "").split(/[.?]/)[0];
  if (team.logo) return `<img class="logo-mono logo-${key} ${cls}" src="${LOGOS}${team.logo}" alt="${escapeHtml(team.name)}" />`;
  return `<span class="logo-badge ${cls}">${escapeHtml(team.badge || "F1")}</span>`;
}
function heatColor(t) {
  if (!Number.isFinite(t) || t <= 0) return "var(--dim)";
  if (t < 80) return "#3d8bff";
  if (t < 88) return "#22d3c5";
  if (t <= 104) return "#22d36b";
  if (t <= 112) return "#ffd23f";
  return "#ff2e3a";
}
function setWidth(el, pct) {
  if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
}
function fmtMj(j) {
  const n = Number(j);
  if (!Number.isFinite(n) || n < 0) return "—";
  return `${(n / 1_000_000).toFixed(2)} MJ`;
}

// ─── 3D car ────────────────────────────────────────────────────────────────
const DAMAGE_CARD_OF = { frontWingL: "Front wing", frontWingR: "Front wing", rearWing: "Rear wing" };
let car = null;
let pitStopPlayed = false;
let focusTimer = 0;
(async () => {
  const status = $("carStatus");
  try {
    const c = new RaceCar3D($("carCanvas"), { clearColor: 0x12151d });
    c.onFocus = ({ key, label, value }) => {
      setText($("focusText"), `${label}${value ? ` · ${Math.round(value)}%` : ""}`);
      $("focusTag").hidden = false;
      clearTimeout(focusTimer);
      focusTimer = setTimeout(() => { $("focusTag").hidden = true; }, 3300);
      const card = document.querySelector(`.dmg[data-part="${DAMAGE_CARD_OF[key] || ""}"]`);
      if (card) {
        card.classList.remove("hit");
        void card.offsetWidth;
        card.classList.add("hit");
      }
    };
    await c.load(GLB_URL);
    car = c;
    window.raceCar = c;
    status.style.display = "none";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        c._resize();
      });
    });
    c.loadTrack(TRACK_GLB_URL)
      .catch((err) => console.warn("[3D track]", err))
      .then(() => c.warmUp());
  } catch (err) {
    console.warn("[3D]", err);
    setText(status, "3D model unavailable");
  }
})();

// ─── RPM lights ────────────────────────────────────────────────────────────
const RPM_LEDS = 15;
for (let i = 0; i < RPM_LEDS; i += 1) {
  const s = document.createElement("span");
  setClass(s, i < 5 ? "g" : i < 10 ? "r" : "b");
  $("rpmLights").appendChild(s);
}

// ─── Track map (vector render of the generated pixel_path) ────────────────
const map = { slug: "", config: null, bounds: null, loading: false };
const SECTOR_COLORS = ["#e10600", "#2f7cf6", "#ffd000"];

async function ensureMap(trackName) {
  const slug = slugify(trackName);
  if (!slug || slug === "unknown" || slug === map.slug || map.loading) return;
  map.loading = true;
  map.slug = slug;
  map.config = null;
  map.bounds = null;
  try {
    const res = await fetch(`${API}/track-map-config/${slug}`);
    if (!res.ok) throw new Error(String(res.status));
    const config = await res.json();
    const path = config.pixel_path;
    if (!Array.isArray(path) || path.length < 2) throw new Error("no path");
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of path) {
      minX = Math.min(minX, pt.px); maxX = Math.max(maxX, pt.px);
      minY = Math.min(minY, pt.py); maxY = Math.max(maxY, pt.py);
    }
    map.config = config;
    map.bounds = { minX, minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  } catch {
    map.config = null;
  } finally {
    map.loading = false;
  }
}

function pathPoint(path, p) {
  const t = Math.max(0, Math.min(1, p)) * (path.length - 1);
  const i = Math.floor(t);
  const a = path[i];
  const b = path[Math.min(path.length - 1, i + 1)];
  const f = t - i;
  return { x: a.px + (b.px - a.px) * f, y: a.py + (b.py - a.py) * f };
}

// Pin the game's sector starts to where the image's sector colours change.
function remapProgress(p, config, sd, trackLen) {
  const img = config.sector_progress;
  const s2 = Number(sd?.sector2_start_m) / trackLen;
  const s3 = Number(sd?.sector3_start_m) / trackLen;
  if (!Array.isArray(img) || !(s2 > 0 && s2 < s3 && s3 < 1) || !(img[0] > 0 && img[0] < img[1] && img[1] < 1)) return p;
  const g = [0, s2, s3, 1];
  const m = [0, img[0], img[1], 1];
  for (let i = 0; i < 3; i += 1) {
    if (p <= g[i + 1]) return m[i] + ((p - g[i]) / (g[i + 1] - g[i])) * (m[i + 1] - m[i]);
  }
  return p;
}

function sectorOf(progress, sp) {
  if (!Array.isArray(sp) || sp.length < 2) return 0;
  if (progress < sp[0]) return 0;
  if (progress < sp[1]) return 1;
  return 2;
}

function strokePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

// Canvas sizes come from a ResizeObserver: reading clientWidth after the per-frame DOM writes would force a synchronous layout.
const canvasSizes = new Map();
function sizeCanvas(canvas) {
  if (!canvasSizes.has(canvas)) {
    const wrap = canvas.parentElement;
    const minH0 = parseFloat(getComputedStyle(wrap).minHeight) || 0;
    canvasSizes.set(canvas, {
      w: wrap.clientWidth,
      h: Math.max(wrap.clientHeight, minH0, 1),
    });
    new ResizeObserver(() => {
      const h = wrap.clientHeight;
      const minH = parseFloat(getComputedStyle(wrap).minHeight) || 0;
      canvasSizes.set(canvas, { w: wrap.clientWidth, h: Math.max(h, minH, 1) });
    }).observe(wrap);
  }
  const { w, h } = canvasSizes.get(canvas);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

// The track outline only changes with the canvas size or circuit, so it is drawn once into two layers
// (asphalt below the yellow-flag glow, sector colours above it) and blitted each frame.
const mapLayers = { key: "", config: null, base: null, top: null, pts: null, toScreen: null };
function mapLayersFor(canvas, dpr) {
  const key = `${canvas.width}x${canvas.height}`;
  if (mapLayers.key === key && mapLayers.config === map.config) return mapLayers;
  const path = map.config.pixel_path;
  const sp = map.config.sector_progress;
  const bnd = map.bounds;
  const pad = 22 * dpr;
  const scale = Math.min((canvas.width - pad * 2) / bnd.w, (canvas.height - pad * 2) / bnd.h);
  const ox = (canvas.width - bnd.w * scale) / 2;
  const oy = (canvas.height - bnd.h * scale) / 2;
  const toScreen = (x, y) => ({ x: ox + (x - bnd.minX) * scale, y: oy + (y - bnd.minY) * scale });
  const pts = path.map((pt) => toScreen(pt.px, pt.py));
  const layer = () => {
    const c = document.createElement("canvas");
    c.width = canvas.width;
    c.height = canvas.height;
    const x = c.getContext("2d");
    x.lineJoin = "round";
    x.lineCap = "round";
    return [c, x];
  };

  const [base, bctx] = layer();
  bctx.strokeStyle = "#05070b";
  bctx.lineWidth = 13 * dpr;
  strokePath(bctx, pts);
  bctx.strokeStyle = "#2a3040";
  bctx.lineWidth = 9 * dpr;
  strokePath(bctx, pts);

  const [top, tctx] = layer();
  tctx.lineWidth = 4 * dpr;
  let runStart = 0;
  let runSector = sectorOf(path[0].progress, sp);
  for (let i = 1; i <= path.length; i += 1) {
    const sec = i < path.length ? sectorOf(path[i].progress, sp) : -1;
    if (sec !== runSector) {
      tctx.strokeStyle = SECTOR_COLORS[runSector];
      strokePath(tctx, pts.slice(runStart, Math.min(path.length, i + 1)));
      runStart = i;
      runSector = sec;
    }
  }
  const s0 = pts[0];
  const s1 = pts[Math.min(pts.length - 1, 4)];
  const ang = Math.atan2(s1.y - s0.y, s1.x - s0.x) + Math.PI / 2;
  const half = 9 * dpr;
  tctx.strokeStyle = "#ffffff";
  tctx.lineWidth = 3 * dpr;
  tctx.lineCap = "butt";
  tctx.beginPath();
  tctx.moveTo(s0.x - Math.cos(ang) * half, s0.y - Math.sin(ang) * half);
  tctx.lineTo(s0.x + Math.cos(ang) * half, s0.y + Math.sin(ang) * half);
  tctx.stroke();

  Object.assign(mapLayers, { key, config: map.config, base, top, pts, toScreen });
  return mapLayers;
}

function drawMap(data, teamByIdx) {
  const canvas = $("map");
  const { dpr } = sizeCanvas(canvas);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const empty = map.config ? "none" : "flex";
  if ($("mapEmpty").style.display !== empty) $("mapEmpty").style.display = empty;
  if (!map.config || !map.bounds || !canvas.width || !canvas.height) return;

  const path = map.config.pixel_path;
  const sp = map.config.sector_progress;
  const { base, top, pts, toScreen } = mapLayersFor(canvas, dpr);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.drawImage(base, 0, 0);

  const sdFlags = data.session_data || {};
  const yellowSectors = [1, 2, 3].map((n) => Number(sdFlags[`sector${n}_flag`]) === 3);
  if (yellowSectors.some(Boolean)) {
    const pulse = 0.45 + 0.35 * Math.sin(performance.now() / 180);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 210, 63, ${pulse})`;
    ctx.shadowColor = "#ffd23f";
    ctx.shadowBlur = 18 * dpr;
    ctx.lineWidth = 16 * dpr;
    let start = -1;
    for (let i = 0; i <= path.length; i += 1) {
      const on = i < path.length && yellowSectors[sectorOf(path[i].progress, sp)];
      if (on && start < 0) start = i;
      if (!on && start >= 0) {
        strokePath(ctx, pts.slice(start, Math.min(path.length, i + 1)));
        start = -1;
      }
    }
    ctx.restore();
  }
  ctx.drawImage(top, 0, 0);

  const trackLen = Number(data.session?.track_length_m) || 0;
  const cars = Array.isArray(data.cars_progress) ? data.cars_progress : [];
  if (trackLen < 1000 || !cars.length) return;
  const playerIdx = Number(data.player_car_index ?? 0);
  const r = 5 * dpr;
  const ordered = [...cars].sort((a, b) => (Number(a.index) === playerIdx) - (Number(b.index) === playerIdx));
  for (const car of ordered) {
    if (Number(car.result_status || 0) <= 1) continue;
    const d = Number(car.lap_distance_m);
    if (!Number.isFinite(d)) continue;
    const p = (((d % trackLen) + trackLen) % trackLen) / trackLen;
    const raw = pathPoint(path, remapProgress(p, map.config, data.session_data, trackLen));
    const pt = toScreen(raw.x, raw.y);
    const isPlayer = Number(car.index) === playerIdx;
    const team = teamByIdx.get(Number(car.index)) || UNKNOWN_TEAM;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isPlayer ? r * 1.5 : r, 0, Math.PI * 2);
    ctx.fillStyle = team.color;
    ctx.fill();
    ctx.lineWidth = isPlayer ? 2.5 * dpr : 1.5 * dpr;
    ctx.strokeStyle = isPlayer ? "#ffffff" : "rgba(5,7,11,0.95)";
    ctx.stroke();
  }
}

// ─── Telemetry trace ───────────────────────────────────────────────────────
const trace = [];
function pushTrace(speed, thr, brk) {
  const now = performance.now();
  trace.push({ t: now, speed, thr, brk });
  while (trace.length && now - trace[0].t > TRACE_SECONDS * 1000) trace.shift();
}
let traceColors = null;
function drawTrace() {
  const canvas = $("trace");
  const { w, h, dpr } = sizeCanvas(canvas);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const speedH = h * 0.62;
  const pedalTop = speedH + 10;
  const pedalH = h - pedalTop - 4;
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  ctx.font = "10px JetBrains Mono";
  ctx.fillStyle = "#5a6275";
  for (const v of [100, 200, 300]) {
    const y = speedH - (v / 360) * speedH;
    ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(w, y); ctx.stroke();
    ctx.fillText(String(v), 0, y + 3);
  }
  ctx.beginPath(); ctx.moveTo(34, pedalTop + pedalH); ctx.lineTo(w, pedalTop + pedalH); ctx.stroke();
  if (trace.length < 2) return;

  const now = performance.now();
  const x = (t) => 34 + (1 - (now - t) / (TRACE_SECONDS * 1000)) * (w - 34);
  const line = (key, color, top, height, max) => {
    ctx.beginPath();
    trace.forEach((s, i) => {
      const y = top + height - (Math.min(max, s[key]) / max) * height;
      if (i === 0) ctx.moveTo(x(s.t), y); else ctx.lineTo(x(s.t), y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  };
  if (!traceColors) {
    const css = getComputedStyle(document.documentElement);
    traceColors = { thr: css.getPropertyValue("--c-thr"), brk: css.getPropertyValue("--c-brk"), speed: css.getPropertyValue("--c-speed") };
  }
  line("thr", traceColors.thr, pedalTop, pedalH, 1);
  line("brk", traceColors.brk, pedalTop, pedalH, 1);
  line("speed", traceColors.speed, 0, speedH, 360);
}

// ─── Lap / sector bookkeeping (client-side bests) ─────────────────────────
const laps = { best: 0, lastSeen: 0, lastLapNum: 0, bestSectors: [0, 0, 0], lastSectors: [0, 0, 0], sessionUid: null };

function trackLaps(data) {
  const lap = data.lap || {};
  const uid = data.session_uid ?? null;
  if (uid !== laps.sessionUid) {
    Object.assign(laps, { best: 0, lastSeen: 0, lastLapNum: 0, bestSectors: [0, 0, 0], lastSectors: [0, 0, 0], sessionUid: uid });
  }
  const lapNum = Number(lap.current_lap_num || 0);
  const last = Number(lap.last_ms || 0);
  if (lapNum !== laps.lastLapNum && laps.lastLapNum && last > 0 && last !== laps.lastSeen) {
    laps.lastSeen = last;
    if (!laps.best || last < laps.best) laps.best = last;
    const s1 = laps.lastSectors[0];
    const s2 = laps.lastSectors[1];
    const s3 = s1 && s2 ? last - s1 - s2 : 0;
    [s1, s2, s3].forEach((v, i) => {
      if (v > 0 && (!laps.bestSectors[i] || v < laps.bestSectors[i])) laps.bestSectors[i] = v;
    });
  }
  laps.lastLapNum = lapNum;
  const sector = Number(lap.current_sector || 0);
  if (sector >= 1 && lap.sector_1_ms > 0) laps.lastSectors[0] = Number(lap.sector_1_ms);
  if (sector >= 2 && lap.sector_2_ms > 0) laps.lastSectors[1] = Number(lap.sector_2_ms);
}

function renderSectors(lap) {
  const sector = Number(lap.current_sector || 0);
  const vals = [lap.sector_1_ms, lap.sector_2_ms, lap.sector_3_ms].map(Number);
  vals.forEach((v, i) => {
    const el = $(`sec${i + 1}`);
    setText(el.querySelector("b"), fmtSector(v));
    setClass(el, "sector");
    if (i === sector) {
      el.classList.add("active");
    } else if (i < sector && v > 0) {
      const best = laps.bestSectors[i];
      el.classList.add(!best || v <= best ? "ob" : v - best < 150 ? "pb" : "slow");
    }
  });
}

// ─── Main render ───────────────────────────────────────────────────────────
let lastSlowRender = 0;
let lastTeamColor = "";

function render(data, now) {
  const slow = now - lastSlowRender > 200;
  if (slow) lastSlowRender = now;
  const lap = data.lap || {};
  const session = data.session || {};
  const sd = data.session_data || {};
  const rs = data.race_state || {};
  const di = data.driver_inputs || {};
  const battery = data.battery || {};
  const fuel = data.fuel || {};
  const td = data.tyre_data || {};
  const damage = data.car_damage || {};
  const participants = Array.isArray(data.participants) ? data.participants : [];
  const playerIdx = Number(data.player_car_index ?? 0);
  const player = participants.find((p) => Number(p.vehicle_idx) === playerIdx) || {};
  const team = teamOf(player.team_id);

  currentPlayer.name = player.name || "Player";
  currentPlayer.team = team;
  const teamByIdx = new Map(participants.map((p) => [Number(p.vehicle_idx), teamOf(p.team_id)]));
  if (lastTeamColor !== team.color) {
    lastTeamColor = team.color;
    document.documentElement.style.setProperty("--team", team.color);
  }
  trackLaps(data);

  // Top bar
  setText($("sessionType"), SESSION_TYPES[Number(session.session_type)] || "—");
  setText($("trackName"), session.track_name && session.track_name !== "Unknown" ? session.track_name : "—");
  setText($("lapNow"), lap.current_lap_num || "—");
  setText($("lapTotal"), session.total_laps || "—");
  setText($("timeLeft"), sd.session_time_left != null ? fmtClock(sd.session_time_left) : "—");
  setText($("weather"), WEATHER[Number(sd.weather)] ?? "—");
  setText($("temps"), sd.track_temperature != null ? `${sd.track_temperature}° / ${sd.air_temperature}°` : "—");
  renderRaceControl(data, now);

  // Hero
  const pos = Number(lap.car_position || rs.position || 0);
  setText($("heroPos"), pos ? `P${pos}` : "P—");
  setText($("heroName"), player.name || "Player");
  setHtml($("heroTeam"), `${logoHtml(team)}<span>${escapeHtml(team.name)}${player.race_number ? ` · #${player.race_number}` : ""}</span>`);

  const speed = Number(data.speed ?? di.speed ?? 0);
  const thr = Number(data.throttle ?? di.throttle ?? 0);
  const brk = Number(data.brake ?? di.brake ?? 0);
  const steer = Math.max(-1, Math.min(1, Number(data.steer ?? di.steer ?? 0)));
  const gear = Number(data.gear ?? di.gear ?? 0);
  const rpm = Number(di.engine_rpm || 0);
  setText($("speed"), Math.round(speed));
  setText($("gear"), gear === 0 ? "N" : gear < 0 ? "R" : gear);
  setText($("rpm"), `${Math.round(rpm).toLocaleString("en-US")} RPM`);
  $("thrBar").style.width = `${thr * 100}%`;
  $("brkBar").style.width = `${brk * 100}%`;
  const wheel = $("steerWheel");
  if (wheel) wheel.style.setProperty("--steer", `${steer * 70}deg`);
  const lit = Math.round(Math.max(0, Math.min(1, (rpm - 9000) / (RPM_MAX - 9000))) * RPM_LEDS);
  [...$("rpmLights").children].forEach((el, i) => el.classList.toggle("on", i < lit));

  const reg26 = Boolean(battery.regulations_2026);
  $("drsChip").hidden = reg26;
  $("aeroChip").hidden = !reg26;
  $("otChip").hidden = !reg26;
  setClass($("drsChip"), `chip${Number(di.drs) === 1 ? " on" : ""}`);
  setClass($("aeroChip"), `chip${Number(battery.active_aero_mode) === 1 ? " on" : battery.active_aero_available ? " ready" : ""}`);
  setClass($("otChip"), `chip${battery.overtake_active ? " boost" : battery.overtake_available ? " ready" : ""}`);
  setText($("ersModeChip"), ERS_MODES[Number(battery.ers_deploy_mode)] || "ERS —");

  const battPct = Math.round(Math.max(0, Math.min(1, Number(battery.ers_store_pct) || 0)) * 100);
  const battRing = $("battRing");
  if (battRing) battRing.style.strokeDashoffset = String(289 * (1 - battPct / 100));
  setText($("battPct"), `${battPct}%`);
  setClass($("battGauge"), `batt-gauge${battery.overtake_active ? " on" : battery.overtake_available ? " ready" : ""}`);
  setText($("battOt"), battery.overtake_active ? "OVERTAKE" : battery.overtake_available ? "READY" : "CHARGING");

  const usedJ = Number(battery.ers_deployed_this_lap);
  const recJ = Math.max(0, Number(battery.ers_harvested_mguk || 0) + Number(battery.ers_harvested_mguh || 0));
  const recMax = Number(battery.ers_harvest_limit_per_lap) > 0 ? Number(battery.ers_harvest_limit_per_lap) : ERS_STORE_J;
  setText($("battUse"), Number.isFinite(usedJ) ? fmtMj(usedJ) : "—");
  setText($("battRec"), recJ || Number.isFinite(battery.ers_harvested_mguk) ? fmtMj(recJ) : "—");
  setWidth($("battUseBar"), Number.isFinite(usedJ) ? (usedJ / ERS_STORE_J) * 100 : 0);
  setWidth($("battRecBar"), recMax ? (recJ / recMax) * 100 : 0);

  pushTrace(speed, thr, brk);
  setText($("lapCurrent"), fmtLap(lap.current_ms));

  void ensureMap(session.track_name);
  drawMap(data, teamByIdx);

  if (!slow) return;

  // Lap timing
  setText($("lapLast"), fmtLap(lap.last_ms));
  setText($("lapBest"), fmtLap(laps.best));
  setText($("gapAhead"), pos > 1 ? fmtGap(rs.delta_to_car_in_front) : "—");
  setText($("gapLeader"), pos > 1 ? fmtGap(rs.delta_to_leader) : "Leader");
  const deltaEl = $("lapDelta");
  if (laps.best && Number(lap.last_ms) > 0) {
    const d = Number(lap.last_ms) - laps.best;
    setText(deltaEl, d === 0 ? "PERSONAL BEST" : `${d > 0 ? "+" : "−"}${(Math.abs(d) / 1000).toFixed(3)}`);
    setClass(deltaEl, `lap-delta mono ${d > 0 ? "up" : "down"}`);
  } else {
    setText(deltaEl, "");
  }
  const invalid = Number(rs.current_lap_invalid) === 1;
  setText($("lapValid"), invalid ? "INVALID" : "VALID");
  setClass($("lapValid"), `panel-tag ${invalid ? "invalid" : "valid"}`);
  renderSectors(lap);

  // Tower
  renderTower(data, participants, teamByIdx, playerIdx);

  setText($("mapTag"), session.track_name && session.track_name !== "Unknown" ? session.track_name : "—");

  // Tyres
  const comp = COMPOUNDS[Number(td.tyre_compound_visual)];
  const compEl = $("compound");
  const compImg = compEl.querySelector("img");
  const compSrc = comp ? TYRES + comp.img : "";
  if (compImg.dataset.src !== compSrc) {
    compImg.dataset.src = compSrc;
    compImg.src = compSrc;
    compImg.style.visibility = comp ? "visible" : "hidden";
  }
  setText(compEl.querySelector("span"), comp ? `${comp.name}${td.tyre_age_laps != null ? ` · ${td.tyre_age_laps} laps` : ""}` : "—");
  const wearByCorner = {};
  for (const c of ["fl", "fr", "rl", "rr"]) {
    const surf = Number(td[`tyre_temp_surface_${c}`]);
    const inner = Number(td[`tyre_temp_inner_${c}`]);
    const wear = Number(td[`tyre_wear_${c}`]);
    const press = Number(td[`tyre_pressure_${c}`]);
    const hasWear = Number.isFinite(wear) && td[`tyre_wear_${c}`] != null;
    if (hasWear) wearByCorner[c.toUpperCase()] = wear;
    const wearColor = hasWear ? gradientCss(WEAR_GRADIENT, wear) : "var(--dim)";
    setHtml($(`tyre${c.toUpperCase()}`), `
      <span class="t-name">${c.toUpperCase()} · ${Number.isFinite(press) && press > 0 ? `${press.toFixed(1)} psi` : "— psi"}</span>
      <span class="t-temp mono" style="color:${heatColor(surf)}">${Number.isFinite(surf) && surf > 0 ? `${Math.round(surf)}°` : "—"}<small> ${Number.isFinite(inner) && inner > 0 ? `in ${Math.round(inner)}°` : ""}</small></span>
      <span class="t-wear">wear<b class="mono" style="color:${wearColor}">${hasWear ? `${Math.round(wear)}%` : "—"}</b></span>
      <span class="t-bar"><i style="width:${hasWear ? Math.round(Math.min(100, (wear / 70) * 100)) : 0}%;background:${wearColor}"></i></span>`);
  }

  // Energy
  const ersPct = Number(battery.ers_store_pct || 0) * 100;
  setText($("ersPct"), `${Math.round(ersPct)}%`);
  setWidth($("ersBar"), ersPct);
  const inTank = Number(fuel.in_tank || 0);
  const cap = Number(fuel.capacity || 0);
  setText($("fuelText"), cap ? `${inTank.toFixed(1)} kg · ${Number(fuel.remaining_laps || 0) >= 0 ? "+" : ""}${Number(fuel.remaining_laps || 0).toFixed(1)} laps` : "—");
  setWidth($("fuelBar"), cap ? (inTank / cap) * 100 : 0);

  // Damage
  const dmg = (k) => Number(damage[k] || 0);
  const parts = [
    ["Front wing", Math.max(dmg("front_wing_damage_left"), dmg("front_wing_damage_right"))],
    ["Rear wing", dmg("rear_wing_damage")],
    ["Floor", Math.max(dmg("floor_damage"), dmg("diffuser_damage"))],
    ["Sidepods", dmg("sidepod_damage")],
    ["Engine", dmg("engine_damage")],
    ["Gearbox", dmg("gearbox_damage")],
  ];
  renderDamageCards(parts);

  if (car) {
    // Start the stop before update() so the new compound is held back until the old wheels are off.
    const me = (Array.isArray(data.cars_progress) ? data.cars_progress : []).find((c) => Number(c.index) === playerIdx);
    const inPit = Number(me?.pit_status || 0) > 0;
    if (inPit && speed < 1 && !pitStopPlayed) {
      pitStopPlayed = true;
      car.pitStop({ nose: Math.max(dmg("front_wing_damage_left"), dmg("front_wing_damage_right")) > 0 });
    }
    if (!inPit) pitStopPlayed = false;
    car.update({
      tyreWear: wearByCorner,
      speed,
      compound: Number(td.tyre_compound_visual),
      damage: {
        frontWingL: dmg("front_wing_damage_left"),
        frontWingR: dmg("front_wing_damage_right"),
        rearWing: dmg("rear_wing_damage"),
        tyreFL: dmg("tyre_damage_fl"),
        tyreFR: dmg("tyre_damage_fr"),
        tyreRL: dmg("tyre_damage_rl"),
        tyreRR: dmg("tyre_damage_rr"),
      },
    });
  }
}

function renderDamageCards(parts) {
  const host = $("damage");
  if (host.children.length !== parts.length) {
    host.innerHTML = parts.map(([k]) => `<div class="dmg" data-part="${k}"><span>${k}</span><b>—</b></div>`).join("");
  }
  parts.forEach(([, v], i) => {
    const el = host.children[i];
    setText(el.querySelector("b"), `${Math.round(v)}%`);
    el.style.setProperty("--dmg-c", gradientCss(DAMAGE_GRADIENT, v));
  });
}

// ─── Race control: flags, VSC, safety car ─────────────────────────────────
const RC_STATES = {
  red: { cls: "flag-red", title: "RED FLAG", sub: "SESSION SUSPENDED · RETURN TO PIT LANE", tower: "RED FLAG" },
  sc: { cls: "flag-sc", title: "SAFETY CAR", sub: "REDUCE SPEED · NO OVERTAKING", tower: "SAFETY CAR" },
  vsc: { cls: "flag-vsc", title: "VIRTUAL SAFETY CAR", sub: "KEEP ABOVE DELTA · NO OVERTAKING", tower: "VSC" },
  formation: { cls: "flag-formation", title: "FORMATION LAP", sub: "FORM UP · NO OVERTAKING", tower: "FORMATION LAP" },
  yellow: { cls: "flag-yellow", title: "YELLOW FLAG", sub: "HAZARD ON TRACK · NO OVERTAKING", tower: "YELLOW" },
  blue: { cls: "flag-blue", title: "BLUE FLAG", sub: "LET THE FASTER CAR THROUGH", tower: null },
  green: { cls: "flag-green", title: "GREEN FLAG", sub: "TRACK CLEAR · RACING RESUMES", tower: null },
};
const rc = { key: "", sig: "", glassKey: "", glassRgb: "", hadHazard: false, greenUntil: 0, redUntil: 0, lastEventSig: "" };

const GLASS_FLAG_ATTR = {
  red: "red",
  yellow: "amber",
  sc: "amber",
  vsc: "amber",
  formation: "ice",
  green: "green",
  blue: "blue",
  "": "green",
};

const GLASS_FLAG_RGB = {
  red: "239 68 68",
  yellow: "250 204 21",
  sc: "250 204 21",
  vsc: "250 204 21",
  formation: "226 232 240",
  green: "34 211 107",
  blue: "59 130 246",
  "": "34 211 107",
};

function applyGlassFlagTint(key) {
  const tone = GLASS_FLAG_ATTR[key] ?? "green";
  const rgb = GLASS_FLAG_RGB[key] ?? GLASS_FLAG_RGB.green;
  if (tone === rc.glassKey && rgb === rc.glassRgb) return;
  rc.glassKey = tone;
  rc.glassRgb = rgb;
  const root = document.documentElement;
  root.dataset.flagGlass = tone;
  root.style.setProperty("--flag-tint-rgb", rgb);
}

function raceControlState(data, now) {
  const sd = data.session_data || {};
  const ev = data.events || {};
  const evSig = `${ev.event_type}|${ev.timestamp ?? ""}`;
  if (ev.event_type === "RDFL" && evSig !== rc.lastEventSig) rc.redUntil = now + 60000;
  if (ev.event_type && ev.event_type !== "RDFL") rc.redUntil = 0;
  rc.lastEventSig = evSig;
  if (now < rc.redUntil) return { key: "red" };
  const rawSc = sd.safety_car_status ?? sd.safetyCarStatus;
  const scMissing = rawSc === undefined || rawSc === null || rawSc === "";
  const scStatus = scMissing ? NaN : Number(rawSc);
  if (scStatus === 1) return { key: "sc" };
  if (scStatus === 2) return { key: "vsc" };
  if (scStatus === 3) return { key: "formation" };
  if (Number.isNaN(scStatus) && (sd.formation_lap || sd.in_formation_hold)) return { key: "formation" };
  const flags = [1, 2, 3].map((n) => Number(sd[`sector${n}_flag`]));
  const yellow = flags.map((f, i) => (f === 3 ? i + 1 : 0)).filter(Boolean);
  if (yellow.length) return { key: "yellow", sectors: yellow };
  if (flags.includes(2)) return { key: "blue" };
  if (flags.includes(1)) return { key: "green" };
  return { key: "" };
}

function renderRaceControl(data, now) {
  const state = raceControlState(data, now);
  let key = state.key;
  const hazard = ["red", "sc", "vsc", "formation", "yellow"].includes(key);
  if (hazard) rc.hadHazard = true;
  else if (rc.hadHazard) {
    rc.hadHazard = false;
    rc.greenUntil = now + 4000;
  }
  if (!key && now < (rc.greenUntil || 0)) key = "green";

  applyGlassFlagTint(key);

  const sig = `${key}|${(state.sectors || []).join(",")}`;
  if (sig === rc.sig) return;
  rc.sig = sig;
  rc.key = key;
  const glow = $("rcGlow");
  const banner = $("rcBanner");
  const towerFlag = $("towerFlag");
  const cfg = RC_STATES[key];
  setClass(glow, `rc-glow${cfg ? ` on ${cfg.cls}` : ""}`);
  banner.hidden = !cfg;
  towerFlag.hidden = !cfg?.tower;
  if (!cfg) return;
  setClass(banner, `rc-banner ${cfg.cls}`);
  setText($("rcTitle"), key === "yellow" ? `YELLOW FLAG · SECTOR ${state.sectors.join(" & ")}` : cfg.title);
  setText($("rcSub"), cfg.sub);
  setClass(towerFlag, `tower-flag ${cfg.cls}`);
  setText(towerFlag, key === "yellow" ? `YELLOW · S${state.sectors.join(" S")}` : cfg.tower || "");
}

function renderTower(data, participants, teamByIdx, playerIdx) {
  const cars = (Array.isArray(data.cars_progress) ? data.cars_progress : [])
    .filter((c) => Number(c.position) > 0 && Number(c.result_status || 0) >= 2)
    .sort((a, b) => Number(a.position) - Number(b.position));
  const nameByIdx = new Map(participants.map((p) => [Number(p.vehicle_idx), p.name]));
  const compByIdx = new Map((data.cars_compounds || []).map((c) => [Number(c.index), Number(c.tyre_compound_visual)]));
  const leaderLap = cars.length ? Number(cars[0].current_lap_num || 0) : 0;
  const rows = cars.map((c) => {
    const idx = Number(c.index);
    const pos = Number(c.position);
    const lapsDown = leaderLap - Number(c.current_lap_num || 0);
    return {
      idx,
      pos,
      team: teamByIdx.get(idx) || UNKNOWN_TEAM,
      comp: COMPOUNDS[compByIdx.get(idx)],
      inPit: Number(c.pit_status || 0) > 0,
      gap: pos === 1 ? "Leader" : lapsDown >= 1 && Number(c.delta_to_leader_ms) > 60000 ? `+${lapsDown} lap${lapsDown > 1 ? "s" : ""}` : fmtGap(c.delta_to_leader_ms),
    };
  });
  // Rows (logos, tyre icons) are rebuilt only when the order or pit/tyre state changes; gaps update in place.
  const host = $("tower");
  setHtml(host, rows
    .map((r) => `<li class="tw-row${r.idx === playerIdx ? " player" : ""}${r.inPit ? " pit" : ""}" style="--row-team:${r.team.color}">
        <span class="tw-pos">${r.pos}</span>
        <span class="tw-stripe"></span>
        <span class="tw-logo">${logoHtml(r.team)}</span>
        <span class="tw-code">${escapeHtml(driverCode(nameByIdx.get(r.idx)))}</span>
        <span class="tw-gap">${r.inPit ? '<span class="tw-pit">PIT</span>' : ""}</span>
        <span class="tw-tyre">${r.comp ? `<img src="${TYRES}${r.comp.img}" alt="${r.comp.name}" />` : ""}</span>
      </li>`)
    .join(""));
  rows.forEach((r, i) => {
    if (!r.inPit) setText(host.children[i]?.querySelector(".tw-gap"), r.gap);
  });
}

// ─── Team radio (TV-style broadcast graphic) ──────────────────────────────
const radio = { items: [], shownId: null, revealTimer: 0 };
const currentPlayer = { name: "Player", team: UNKNOWN_TEAM };
const WORD_MS = 190;

function pushRadio(item) {
  const existing = radio.items.find((r) => r.id === item.id);
  if (existing) {
    existing.playback = item.playback || existing.playback;
    renderRadio();
    return;
  }
  radio.items.unshift(item);
  radio.items.length = Math.min(radio.items.length, 8);
  renderRadio();
}

function radioCardHtml(item, fresh) {
  const team = item.team || UNKNOWN_TEAM;
  const parts = String(item.driver || "Player").trim().split(/\s+/);
  const last = parts.pop();
  const first = parts.join(" ");
  const words = (text) => escapeHtml(text).split(/\s+/).map((w) => `<span class="w${fresh ? "" : " on"}">${w}</span>`).join(" ");
  const lines = item.lines
    .map((l) => `<div class="tr-line ${l.who}"><span class="tr-who">${l.who === "driver" ? escapeHtml(driverCode(item.driver)) : "Engineer"}</span><p>${words(l.text)}</p></div>`)
    .join("");
  const action = String(item.action || "").toLowerCase();
  return `<article class="tr-card${fresh ? " fresh" : " old"}" style="--tc:${team.color}">
    <header class="tr-head">
      <span class="tr-logo">${logoHtml(team)}</span>
      <span class="tr-name"><small>${escapeHtml(first)}</small><b>${escapeHtml(last)}</b></span>
      <span class="tr-label"><span class="tr-wave"><i></i><i></i><i></i><i></i><i></i></span>TEAM RADIO</span>
    </header>
    <div class="tr-body">
      ${lines}
      <div class="tr-meta">${action ? `<span class="eng-pill ${escapeHtml(action)}">${escapeHtml(action.replace("_", " ").toUpperCase())}</span>` : ""}${item.playback ? `<span>${escapeHtml(item.playback)}</span>` : ""}<span>${escapeHtml(item.lapTxt || "")}</span></div>
    </div>
  </article>`;
}

function renderRadio() {
  const feed = $("radioFeed");
  if (!radio.items.length) {
    feed.innerHTML = '<p class="muted radio-empty">Hold the button to ask, or wait for a call that matters.</p>';
    return;
  }
  const newest = radio.items[0];
  const fresh = newest.id !== radio.shownId;
  radio.shownId = newest.id;
  const scroll = feed.scrollTop;
  const before = feed.scrollHeight;
  feed.innerHTML = radio.items.map((it, i) => radioCardHtml(it, i === 0 && fresh)).join("");
  const grew = feed.scrollHeight - before;
  feed.scrollTop = scroll > 0 ? scroll + Math.max(0, grew) : 0;
  if (!fresh) return;
  clearInterval(radio.revealTimer);
  const words = [...feed.querySelectorAll(".tr-card.fresh .w")];
  let i = 0;
  radio.revealTimer = setInterval(() => {
    if (i >= words.length) {
      clearInterval(radio.revealTimer);
      feed.querySelector(".tr-card.fresh")?.classList.add("done");
      return;
    }
    words[i].classList.add("on");
    i += 1;
  }, WORD_MS);
}

async function pollEngineer() {
  if (source !== "live") return;
  try {
    const res = await fetch(`${API}/api/race-engineer/messages`);
    if (!res.ok) return;
    const payload = await res.json();
    const msgs = Array.isArray(payload.messages) ? payload.messages.slice(-8) : [];
    for (const m of msgs) {
      if (window.RaceRadio) RaceRadio.speakIfRadio(m);
      const lines = Array.isArray(m.lines) && m.lines.length
        ? m.lines.map((l) => ({ who: l.who === "driver" ? "driver" : "engineer", text: l.text || "" }))
        : [{ who: "engineer", text: m.text || "" }];
      pushRadio({
        id: m.event_id ? `live-${m.event_id}` : `live-${m.emitted_utc}`,
        driver: currentPlayer.name,
        team: currentPlayer.team,
        action: m.action,
        playback: m.playback || "",
        lapTxt: m.live_lap != null ? `LAP ${m.live_lap}` : m.lap_number != null ? `AFTER LAP ${m.lap_number}` : "",
        lines: lines,
      });
    }
  } catch {
    /* backend offline */
  }
}
setInterval(pollEngineer, 3000);

if (window.RaceRadio) {
  const radioStatus = $("radioStatus");
  RaceRadio.setStatusHandler((text) => {
    if (radioStatus) radioStatus.textContent = text;
  });
  const radioAskInput = $("radioAsk");
  RaceRadio.bindPtt($("radioPtt"), {
    getText: () => (radioAskInput && radioAskInput.value ? radioAskInput.value.trim() : ""),
    clearText: () => {
      if (radioAskInput) radioAskInput.value = "";
    },
  });
  const askForm = $("radioAskForm");
  if (askForm) {
    askForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const text = (radioAskInput && radioAskInput.value ? radioAskInput.value : "").trim();
      if (!text || askForm.dataset.busy === "1") return;
      askForm.dataset.busy = "1";
      radioAskInput.value = "";
      if (radioStatus) radioStatus.textContent = "Sending...";
      try {
        await RaceRadio.submitTalk(text);
        pushRadio({
          id: `live-ask-${Date.now()}`,
          driver: currentPlayer.name,
          team: currentPlayer.team,
          action: "",
          playback: "",
          lapTxt: "RADIO",
          lines: [{ who: "driver", text: text }],
        });
        if (radioStatus) radioStatus.textContent = "Sent — reply plays on team radio when ready.";
      } catch (_err) {
        if (radioStatus) radioStatus.textContent = "Could not reach the engineer";
      } finally {
        askForm.dataset.busy = "0";
      }
    });
  }
}

// ─── Demo stream (used until the game sends data) ─────────────────────────
// 2026 grid: 11 teams, 22 cars.
const DEMO_GRID = [
  ["Oscar Piastri", 484, 16], ["Lando Norris", 484, 17], ["Max Verstappen", 478, 16], ["Charles Leclerc", 477, 17],
  ["Lewis Hamilton", 477, 18], ["George Russell", 476, 16], ["Kimi Antonelli", 476, 17], ["Isack Hadjar", 478, 17],
  ["Fernando Alonso", 480, 18], ["Lance Stroll", 480, 17], ["Pierre Gasly", 481, 16], ["Franco Colapinto", 481, 17],
  ["Alex Albon", 479, 17], ["Carlos Sainz", 479, 18], ["Liam Lawson", 482, 16], ["Arvid Lindblad", 482, 17],
  ["Esteban Ocon", 483, 18], ["Oliver Bearman", 483, 17], ["Nico Hulkenberg", 485, 16], ["Gabriel Bortoleto", 485, 18],
  ["Sergio Perez", 486, 17], ["Valtteri Bottas", 486, 18],
];
const DEMO_PLAYER = 3;
const DEMO_TRACK_LEN = 5278;
const DEMO_LAP_MS = 80500;
const DEMO_LOOP_S = 120;
const DEMO_RADIO = [
  { at: 2, action: "info", lines: [["engineer", "Radio check. Target is one twenty point nine, tyres look good. Keep managing the fronts."]] },
  { at: 10, action: "stay_out", lines: [["engineer", "We see front wing damage, right side, thirty-four percent. Balance change is small, stay out."], ["driver", "Copy. Bit of understeer in nine and ten."]] },
  { at: 14, action: "box", lines: [["engineer", "Box, box. Mediums are done, hards are ready. We'll change the nose as well."], ["driver", "Box, copy."]] },
  { at: 29, action: "info", lines: [["engineer", "Yellow flag sector two, car in the gravel at turn eleven. No overtaking."]] },
  { at: 31, action: "push", lines: [["engineer", "Good stop, eight point two with the nose. Hards are on, bring them in gently for two laps."]] },
  { at: 54, action: "info", lines: [["engineer", "Rear wing damage, twenty-two percent. You'll lose about two tenths on the straights."], ["driver", "Understood, I felt the contact."]] },
  { at: 63, action: "info", lines: [["engineer", "VSC, VSC. Stay positive to the delta."]] },
  { at: 81, action: "stay_out", lines: [["engineer", "Safety car deployed. Stay out, we're on the hards already. Keep the tyres warm."], ["driver", "Copy, staying out."]] },
  { at: 97, action: "info", lines: [["engineer", "Front-left tyre damage. Tell us if the vibrations get worse."], ["driver", "It's okay for now."]] },
  { at: 112, action: "push", lines: [["engineer", "Push now. Gap to Hamilton one point two, overtake is available."], ["driver", "Let's go!"]] },
];
let demoStart = performance.now();
let demoRadioFired = new Set();

function demoRadioTick(t, lapNum) {
  const loop = Math.floor(t / DEMO_LOOP_S);
  const tl = t % DEMO_LOOP_S;
  for (const [i, msg] of DEMO_RADIO.entries()) {
    const id = `demo-${loop}-${i}`;
    if (tl >= msg.at && !demoRadioFired.has(id)) {
      demoRadioFired.add(id);
      pushRadio({
        id,
        driver: currentPlayer.name,
        team: currentPlayer.team,
        action: msg.action,
        lapTxt: `LAP ${lapNum}`,
        lines: msg.lines.map(([who, text]) => ({ who, text })),
      });
    }
  }
}

function demoFrame(now) {
  const t = (now - demoStart) / 1000;
  const tl = t % DEMO_LOOP_S;
  const between = (a, b) => tl >= a && tl < b;
  const lapT = (t * 1000) % DEMO_LAP_MS;
  const lapNum = 12 + Math.floor((t * 1000) / DEMO_LAP_MS);
  const phase = lapT / DEMO_LAP_MS;
  const wave = Math.sin(phase * Math.PI * 14);
  let thr = Math.max(0, Math.min(1, 0.7 + wave * 0.5));
  let brk = wave < -0.75 ? Math.min(1, (-wave - 0.75) * 4) : 0;
  const raceSpeed = 175 + 150 * (0.5 + 0.5 * Math.sin(phase * Math.PI * 14 + 0.9));
  let steer = Math.max(-1, Math.min(1, Math.sin(phase * Math.PI * 18 + 0.4) * (0.2 + brk * 0.65) + Math.sin(phase * Math.PI * 5) * 0.12));
  // Scripted stop with a nose change: pit entry 15 s, stationary 20–28.2 s, back to racing speed by 34 s.
  const PIT_LIMIT = 80;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
  const inPitLane = between(15, 34);
  const stopped = between(20, 28.2);
  let speed = raceSpeed;
  if (between(15, 17)) speed = raceSpeed + (PIT_LIMIT - raceSpeed) * smooth((tl - 15) / 2);
  else if (between(17, 20)) speed = PIT_LIMIT * (1 - smooth((tl - 19.1) / 0.9));
  else if (stopped) speed = 0;
  else if (between(28.2, 32.5)) speed = PIT_LIMIT * smooth((tl - 28.2) / 0.9);
  else if (between(32.5, 34)) speed = PIT_LIMIT + (raceSpeed - PIT_LIMIT) * smooth((tl - 32.5) / 1.5);
  if (inPitLane) {
    const decel = between(15, 17) || between(19.1, 20);
    const launch = between(28.2, 29.1) || between(32.5, 34);
    thr = stopped || decel ? 0 : launch ? 1 : 0.35;
    brk = decel ? 0.7 : stopped ? 0.2 : 0;
    steer *= 0.25;
  }
  const gear = speed < 1 ? 0 : Math.max(inPitLane ? 1 : 2, Math.min(8, Math.round(speed / 42)));
  const rpm = speed < 1 ? 4200 : 9800 + ((speed % 42) / 42) * 3200;
  const sector = phase < 0.33 ? 0 : phase < 0.68 ? 1 : 2;
  const s1 = 26410;
  const s2 = 28755;
  const cars_progress = DEMO_GRID.map((_, i) => {
    const d = (phase * DEMO_TRACK_LEN - i * 70 + DEMO_TRACK_LEN * 4) % DEMO_TRACK_LEN;
    return {
      index: i, position: i + 1, delta_to_leader_ms: i * 1180 + (i ? 230 : 0),
      delta_to_car_in_front_ms: i ? 1180 : 0, current_lap_num: lapNum, pit_status: i === 14 || (i === DEMO_PLAYER && inPitLane) ? (i === DEMO_PLAYER && stopped ? 2 : 1) : 0,
      lap_distance_m: d, result_status: 2,
    };
  });
  demoRadioTick(t, lapNum);
  const fitted = tl >= 20;
  const wearAdd = fitted ? (tl - 20) * 0.3 : tl * 0.42;
  const wearBase = fitted ? [0.5, 0.6, 0.4, 0.4] : [14, 16, 10, 12];
  const visual = fitted ? 18 : 17;
  return {
    session_uid: "demo",
    speed, throttle: thr, brake: brk, steer, gear, player_car_index: DEMO_PLAYER,
    driver_inputs: { speed, throttle: thr, brake: brk, steer, gear, engine_rpm: rpm, drs: 0 },
    lap: {
      current_ms: lapT, last_ms: 80912, current_lap_num: lapNum, current_sector: sector, car_position: DEMO_PLAYER + 1,
      sector_1_ms: sector === 0 ? lapT : s1, sector_2_ms: sector === 0 ? 0 : sector === 1 ? lapT - s1 : s2,
      sector_3_ms: sector === 2 ? lapT - s1 - s2 : 0, lap_distance_m: cars_progress[DEMO_PLAYER].lap_distance_m,
    },
    race_state: { position: DEMO_PLAYER + 1, delta_to_car_in_front: 1180, delta_to_leader: 3770, current_lap_invalid: 0 },
    session: { track_name: DEMO_TRACK, track_length_m: DEMO_TRACK_LEN, total_laps: 58, session_type: 15 },
    session_data: {
      session_time_left: 5400 - t, weather: 1, track_temperature: 38, air_temperature: 24,
      safety_car_status: between(0, 22) ? 3 : between(62, 74) ? 2 : between(80, 92) ? 1 : 0,
      sector1_flag: 0,
      sector2_flag: between(28, 40) ? 3 : 0,
      sector3_flag: between(104, 110) ? 2 : 0,
      sector2_start_m: 1742, sector3_start_m: 3589,
    },
    battery: {
      ers_store_pct: 0.55 + 0.3 * Math.sin(t / 9), ers_deploy_mode: 1, regulations_2026: true,
      active_aero_mode: speed > 290 ? 1 : 0, active_aero_available: true,
      overtake_available: !between(0, 18) && !between(62, 92),
      overtake_active: between(112, 120),
      ers_deployed_this_lap: phase * 1_850_000,
      ers_harvested_mguk: phase * 980_000,
      ers_harvested_mguh: phase * 420_000,
      ers_harvest_limit_per_lap: 2_400_000,
    },
    fuel: { in_tank: 41.8 - t * 0.01, capacity: 110, remaining_laps: 1.4 },
    tyres: { surface_temp: [96, 98, 101, 103], brakes_temp: [520, 540, 610, 640] },
    tyre_data: {
      tyre_compound_visual: visual, tyre_age_laps: fitted ? Math.floor((tl - 20) / (DEMO_LAP_MS / 1000)) : 11,
      tyre_temp_surface_fl: 101, tyre_temp_surface_fr: 103, tyre_temp_surface_rl: 96, tyre_temp_surface_rr: 98,
      tyre_temp_inner_fl: 104, tyre_temp_inner_fr: 106, tyre_temp_inner_rl: 99, tyre_temp_inner_rr: 100,
      tyre_wear_fl: wearBase[0] + wearAdd * 1.05, tyre_wear_fr: wearBase[1] + wearAdd * 1.15, tyre_wear_rl: wearBase[2] + wearAdd * 0.85, tyre_wear_rr: wearBase[3] + wearAdd * 0.9,
      tyre_pressure_fl: 23.1, tyre_pressure_fr: 23.2, tyre_pressure_rl: 21.4, tyre_pressure_rr: 21.5,
    },
    car_damage: {
      front_wing_damage_left: 0, front_wing_damage_right: tl < 8 || tl >= 21 ? 0 : tl < 11 ? 12 : 48,
      rear_wing_damage: tl < 52 ? 0 : 22, floor_damage: 0, diffuser_damage: 0, sidepod_damage: 0,
      engine_damage: 0, gearbox_damage: 0,
      tyre_damage_fl: tl < 95 ? 0 : 14, tyre_damage_fr: 0, tyre_damage_rl: 0, tyre_damage_rr: 0,
    },
    participants: DEMO_GRID.map(([name, teamId], i) => ({ vehicle_idx: i, name, team_id: teamId, race_number: i + 1 })),
    cars_compounds: DEMO_GRID.map(([, , comp], i) => ({ index: i, tyre_compound_visual: i === DEMO_PLAYER ? visual : comp })),
    cars_progress,
  };
}

// ─── Data source: Demo, Live, or a 15-lap engineer test ───────────────────
let latest = null;
let liveAt = 0;
let source = "demo";
const pitCard = new PitStrategyCard($("pitPlan"), {
  api: API,
  tyresPath: TYRES,
  compounds: COMPOUNDS,
  colors: COMPOUND_CSS,
  fixture: fixtureFromUrl(window.location.search),
});
pitCard.setMode(source === "live" ? "live" : "demo");
const TEST_LAP_S = 5;
let testLaps = [];
let testStart = 0;
let testFired = new Set();

function noteTestLap(row) {
  if (!row || testFired.has(row.lap)) return;
  testFired.add(row.lap);
  const status = $("radioStatus");
  if (status && status.textContent !== "Asking...") {
    status.textContent = row.speak ? `Lap ${row.lap} of 15.` : `Lap ${row.lap} of 15. Quiet.`;
  }
  fetch(`${API}/api/race-engineer/test-race/lap`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lap: row.lap }),
  }).catch(() => {});
  if (!row.speak || !row.radio_line) return;
  pushRadio({
    id: `test-${row.lap}`,
    driver: currentPlayer.name,
    team: currentPlayer.team,
    action: row.action,
    lapTxt: `LAP ${row.lap}`,
    lines: [{ who: "engineer", text: row.radio_line }],
  });
  if (window.RaceRadio) {
    RaceRadio.speakIfRadio({
      speak: true,
      kind: "lap_radio",
      event_id: `test-lap-${row.lap}`,
      text: row.radio_line,
      emitted_utc: new Date().toISOString(),
    });
  }
}

function testFrame(now) {
  const row = testLaps[0];
  if (!row) return demoFrame(now);
  const elapsed = Math.max(0, (now - testStart) / 1000);
  const span = TEST_LAP_S * testLaps.length;
  const clamped = Math.min(elapsed, span - 0.001);
  const idx = Math.min(testLaps.length - 1, Math.floor(clamped / TEST_LAP_S));
  const lapRow = testLaps[idx];
  const phase = (clamped - idx * TEST_LAP_S) / TEST_LAP_S;
  noteTestLap(lapRow);
  const wave = Math.sin(phase * Math.PI * 14);
  let thr = Math.max(0, Math.min(1, 0.7 + wave * 0.5));
  let brk = wave < -0.75 ? Math.min(1, (-wave - 0.75) * 4) : 0;
  let speed = 175 + 150 * (0.5 + 0.5 * Math.sin(phase * Math.PI * 14 + 0.9));
  let steer = Math.max(-1, Math.min(1, Math.sin(phase * Math.PI * 18 + 0.4) * (0.2 + brk * 0.65)));
  const inPit = lapRow.in_pit && phase > 0.62;
  const stopped = lapRow.in_pit && phase > 0.74 && phase < 0.88;
  if (stopped) {
    speed = 0;
    thr = 0;
    brk = 0.2;
    steer = 0;
  } else if (inPit) {
    speed = 78;
    thr = 0.3;
    brk = phase < 0.74 ? 0.45 : 0;
  }
  const gear = speed < 1 ? 0 : Math.max(inPit ? 1 : 2, Math.min(8, Math.round(speed / 42)));
  const rpm = speed < 1 ? 4200 : 9800 + ((speed % 42) / 42) * 3200;
  const sector = phase < 0.33 ? 0 : phase < 0.68 ? 1 : 2;
  const lapMs = Number(lapRow.last_lap_ms) || 80500;
  const lapT = phase * lapMs;
  const s1 = Math.round(lapMs * 0.33);
  const s2 = Math.round(lapMs * 0.35);
  const visual = lapRow.compound === "hard" ? 18 : 17;
  const wear = Number(lapRow.wear_pct) + phase * 0.6;
  const cars_progress = DEMO_GRID.map((_, i) => ({
    index: i,
    position: i + 1,
    delta_to_leader_ms: i === 0 ? 0 : Number(lapRow.gap_leader_ms) + (i - DEMO_PLAYER) * 900,
    delta_to_car_in_front_ms: i === 0 ? 0 : i === DEMO_PLAYER + 1 ? Number(lapRow.gap_behind_ms) : i === DEMO_PLAYER ? Number(lapRow.gap_ahead_ms) : 1100,
    current_lap_num: lapRow.lap,
    pit_status: i === DEMO_PLAYER && stopped ? 2 : i === DEMO_PLAYER && inPit ? 1 : 0,
    lap_distance_m: (phase * DEMO_TRACK_LEN + i * 40) % DEMO_TRACK_LEN,
    result_status: 2,
  }));
  const lapsLeft = Math.max(0, 15 - lapRow.lap + (1 - phase));
  return {
    session_uid: "test-15",
    speed, throttle: thr, brake: brk, steer, gear, player_car_index: DEMO_PLAYER,
    driver_inputs: { speed, throttle: thr, brake: brk, steer, gear, engine_rpm: rpm, drs: 0 },
    lap: {
      current_ms: lapT, last_ms: lapMs, current_lap_num: lapRow.lap, current_sector: sector, car_position: DEMO_PLAYER + 1,
      sector_1_ms: sector === 0 ? lapT : s1,
      sector_2_ms: sector === 0 ? 0 : sector === 1 ? Math.max(0, lapT - s1) : s2,
      sector_3_ms: sector === 2 ? Math.max(0, lapT - s1 - s2) : 0,
      lap_distance_m: cars_progress[DEMO_PLAYER].lap_distance_m,
    },
    race_state: {
      position: DEMO_PLAYER + 1,
      delta_to_car_in_front: lapRow.gap_ahead_ms,
      delta_to_leader: lapRow.gap_leader_ms,
      current_lap_invalid: 0,
    },
    session: { track_name: DEMO_TRACK, track_length_m: DEMO_TRACK_LEN, total_laps: 15, session_type: 15 },
    session_data: {
      session_time_left: lapsLeft * (lapMs / 1000),
      weather: 1, track_temperature: 38, air_temperature: 24,
      safety_car_status: 0, sector1_flag: 0, sector2_flag: 0, sector3_flag: 0,
      sector2_start_m: 1742, sector3_start_m: 3589,
    },
    battery: {
      ers_store_pct: 0.45 + 0.25 * Math.sin(phase * Math.PI * 2),
      ers_deploy_mode: 1, regulations_2026: true,
      active_aero_mode: speed > 290 ? 1 : 0, active_aero_available: true,
      overtake_available: !inPit, overtake_active: false,
      ers_deployed_this_lap: phase * 1_600_000,
      ers_harvested_mguk: phase * 900_000,
      ers_harvested_mguh: phase * 380_000,
      ers_harvest_limit_per_lap: 2_400_000,
    },
    fuel: { in_tank: lapRow.fuel_kg, capacity: 110, remaining_laps: lapsLeft },
    tyres: { surface_temp: [96, 98, 101, 103], brakes_temp: [520, 540, 610, 640] },
    tyre_data: {
      tyre_compound_visual: visual,
      tyre_age_laps: lapRow.tyre_age,
      tyre_temp_surface_fl: 101, tyre_temp_surface_fr: 103, tyre_temp_surface_rl: 96, tyre_temp_surface_rr: 98,
      tyre_temp_inner_fl: 104, tyre_temp_inner_fr: 106, tyre_temp_inner_rl: 99, tyre_temp_inner_rr: 100,
      tyre_wear_fl: wear, tyre_wear_fr: wear + 1.2, tyre_wear_rl: wear * 0.8, tyre_wear_rr: wear * 0.85,
      tyre_pressure_fl: 23.1, tyre_pressure_fr: 23.2, tyre_pressure_rl: 21.4, tyre_pressure_rr: 21.5,
    },
    car_damage: {
      front_wing_damage_left: 0, front_wing_damage_right: 0, rear_wing_damage: 0,
      floor_damage: 0, diffuser_damage: 0, sidepod_damage: 0, engine_damage: 0, gearbox_damage: 0,
      tyre_damage_fl: 0, tyre_damage_fr: 0, tyre_damage_rl: 0, tyre_damage_rr: 0,
    },
    car_setup: { front_wing: 8, brake_bias: 56, on_throttle_diff: 55, off_throttle_diff: 50 },
    participants: DEMO_GRID.map(([name, teamId], i) => ({ vehicle_idx: i, name, team_id: teamId, race_number: i + 1 })),
    cars_compounds: DEMO_GRID.map(([, , comp], i) => ({ index: i, tyre_compound_visual: i === DEMO_PLAYER ? visual : comp })),
    cars_progress,
  };
}

function liveFresh(now = performance.now()) {
  return !!(latest && now - liveAt < 4000);
}

function syncSourceButtons() {
  const demoOn = source === "demo";
  const liveOn = source === "live";
  const testOn = source === "test";
  const linked = liveOn && liveFresh();
  $("btnDemo").classList.toggle("on", demoOn);
  $("btnDemo").setAttribute("aria-pressed", demoOn ? "true" : "false");
  $("btnLive").classList.toggle("on", liveOn);
  $("btnLive").classList.toggle("linked", linked);
  $("btnLive").setAttribute("aria-pressed", liveOn ? "true" : "false");
  $("btnLive").title = !liveOn
    ? "Use telemetry from the game"
    : linked
      ? "Receiving F1 26 telemetry"
      : "Waiting for F1 26 telemetry";
  const testBtn = $("btnTest");
  if (testBtn) {
    testBtn.classList.toggle("on", testOn);
    testBtn.setAttribute("aria-pressed", testOn ? "true" : "false");
    testBtn.title = "Play a 15-lap engineer test";
  }
}

function setSource(next) {
  if (next !== "demo" && next !== "live") return;
  if (next === source) return;
  source = next;
  radio.items = [];
  radio.shownId = null;
  demoRadioFired = new Set();
  testFired = new Set();
  renderRadio();
  if (source === "demo") {
    demoStart = performance.now();
    pitCard.setMode("demo");
  }
  if (source === "live") {
    void pollEngineer();
    pitCard.setMode("live");
  }
  syncSourceButtons();
}

async function startTest() {
  const status = $("radioStatus");
  if (status) status.textContent = "Loading 15-lap test...";
  try {
    const res = await fetch(`${API}/api/race-engineer/test-race`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (!Array.isArray(data.laps) || !data.laps.length) throw new Error("empty test");
    testLaps = data.laps;
    testStart = performance.now();
    testFired = new Set();
    source = "test";
    pitCard.setMode("off");
    radio.items = [];
    radio.shownId = null;
    renderRadio();
    syncSourceButtons();
    if (status) status.textContent = "Lap 1 of 15.";
  } catch {
    if (status) status.textContent = "Test data needs the backend on port 8000.";
  }
}

let sourcePickedByUser = false;
$("btnDemo").addEventListener("click", () => { sourcePickedByUser = true; setSource("demo"); });
$("btnLive").addEventListener("click", () => { sourcePickedByUser = true; setSource("live"); });
$("btnTest").addEventListener("click", () => { sourcePickedByUser = true; void startTest(); });

const DB_REC_VIEW = {
  recording: ["REC", "Writing race telemetry to the database"],
  idle: ["DB READY", "Database connected · waiting for game data"],
  stalled: ["NOT RECORDING", "Game data is arriving but nothing has been written to the database in the last 5 s"],
  error: ["DB ERROR", "Database connection or write failed"],
  stopped: ["DB STOPPED", "Database writer thread is not running · restart the backend"],
  disabled: ["DB OFF", "Recording disabled · set F1_PG_ENABLED=1 in Backend/.env"],
  offline: ["DB ?", "Backend unreachable"],
};

async function pollDbRecording() {
  let state = "offline";
  let detail = "";
  try {
    const res = await fetch(`${API}/api/db/recording-status`, { cache: "no-store" });
    if (res.ok) {
      const s = await res.json();
      state = DB_REC_VIEW[s.state] ? s.state : "error";
      if (s.flushed_rows != null) detail += `\nRows written: ${s.flushed_rows}`;
      if (s.last_write_age_s != null) detail += `\nLast write: ${s.last_write_age_s}s ago`;
      if (s.session_uid) detail += `\nSession: ${s.session_uid}`;
      if (s.dropped) detail += `\nDropped (queue full): ${s.dropped}`;
      if (s.last_error && state !== "recording") detail += `\nLast error: ${s.last_error}`;
    }
  } catch {
    /* backend down */
  }
  const el = $("dbRec");
  const [label, title] = DB_REC_VIEW[state];
  el.className = `db-rec is-${state}`;
  el.title = title + detail;
  setText($("dbRecLabel"), label);
}
void pollDbRecording();
setInterval(pollDbRecording, 2000);

function connect() {
  let ws;
  try {
    ws = new WebSocket(WS_URL);
  } catch {
    setTimeout(connect, 3000);
    return;
  }
  ws.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data);
      const hasGame = Number(data?.session?.track_length_m) > 0 || (Array.isArray(data?.participants) && data.participants.length);
      if (hasGame) {
        latest = data;
        liveAt = performance.now();
        // The game is sending: show the real race and the real engineer, not the demo.
        // Only a button the driver pressed himself keeps the page on demo or test.
        if (source === "demo" && !sourcePickedByUser) setSource("live");
      }
    } catch {
      /* ignore malformed frame */
    }
  };
  ws.onclose = () => setTimeout(connect, 2500);
}
connect();

function bindPortraitBannerInset() {
  const topbar = document.querySelector(".topbar");
  if (!topbar) return;
  const sync = () => {
    const rect = topbar.getBoundingClientRect();
    document.documentElement.style.setProperty("--port-topbar-bottom", `${Math.ceil(rect.bottom + 6)}px`);
  };
  sync();
  new ResizeObserver(sync).observe(topbar);
  window.addEventListener("resize", sync, { passive: true });
}
bindPortraitBannerInset();

function frame(now) {
  if (source === "live") {
    syncSourceButtons();
    if (latest) {
      pitCard.setLive({
        session: latest.session_uid,
        visualId: latest.tyre_data?.tyre_compound_visual,
        lap: latest.lap?.current_lap_num,
      });
      render(latest, now);
    }
  } else if (source === "test") {
    render(testFrame(now), now);
  } else {
    render(demoFrame(now), now);
  }
  drawTrace();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
