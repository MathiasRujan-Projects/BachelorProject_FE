// ─── Chassis 3D (reuse pitwall Chassis3D) ─────────────────────────────────────
(async () => {
  try {
    const mod = await import("../pitwall/chassis3d.js");
    const canvas = document.getElementById("chassis3dCanvas");
    if (!canvas) return;
    const chassis = new mod.Chassis3D(canvas);
    window.__chassis3d = chassis;

    const GLB_CANDIDATES = [
      "../pitwall/fia_f1_2026_car.glb",
      "../pitwall/f1_2026.glb",
      "../3dModel/fia_f1_2026_car.glb",
    ];
    const statusEl = document.getElementById("chassis3dStatus");
    const overlay = document.getElementById("chassis3dOverlay");
    const ctrlsEl = document.getElementById("chassis3dControls");

    async function findGlb() {
      for (const url of GLB_CANDIDATES) {
        try {
          const r = await fetch(url, { method: "HEAD" });
          if (r.ok) return url;
        } catch {
          /* skip */
        }
      }
      // HEAD may be blocked; try GET range-less existence via fetch abort
      for (const url of GLB_CANDIDATES) {
        try {
          const r = await fetch(url, { method: "GET", headers: { Range: "bytes=0-0" } });
          if (r.ok || r.status === 206) return url;
        } catch {
          /* skip */
        }
      }
      return null;
    }

    if (statusEl) statusEl.textContent = "Loading 3D model…";
    const glbUrl = await findGlb();
    if (!glbUrl) {
      if (statusEl) statusEl.textContent = "GLB not found — place fia_f1_2026_car.glb in pitwall/";
      return;
    }
    chassis
      .load(glbUrl)
      .then(() => {
        if (overlay) overlay.style.display = "none";
        if (ctrlsEl) ctrlsEl.hidden = false;
        const rotateBtn = document.getElementById("chassis3dRotateBtn");
        const resetBtn = document.getElementById("chassis3dResetBtn");
        if (rotateBtn) {
          let rotating = true;
          rotateBtn.addEventListener("click", () => {
            rotating = !rotating;
            chassis.setAutoRotate(rotating);
            rotateBtn.textContent = rotating ? "⟳ AUTO" : "⟳ OFF";
          });
        }
        if (resetBtn) resetBtn.addEventListener("click", () => chassis.reset());
      })
      .catch((err) => {
        console.warn("[Chassis3D]", err);
        if (statusEl) statusEl.textContent = "Failed to load 3D model";
      });
  } catch (err) {
    console.warn("[Chassis3D] Module load failed:", err);
    const statusEl = document.getElementById("chassis3dStatus");
    if (statusEl) statusEl.textContent = "3D module unavailable";
  }
})();

// ─── Dashboard logic ──────────────────────────────────────────────────────────
(() => {
  const WS_URL = "ws://localhost:8000/ws";
  const API_BASE = "http://localhost:8000";
  const RPM_MAX = 15000;
  const FUEL_KG_PER_L = 0.74;
  const HISTORY = 180;
  const TYRE_RL = 0;
  const TYRE_RR = 1;
  const TYRE_FL = 2;
  const TYRE_FR = 3;
  const TYRE_CORNERS = { fl: TYRE_FL, fr: TYRE_FR, rl: TYRE_RL, rr: TYRE_RR };

  const $ = (id) => document.getElementById(id);

  const SESSION_TYPE_LABELS = {
    1: "PRACTICE 1",
    2: "PRACTICE 2",
    3: "PRACTICE 3",
    4: "PRACTICE",
    5: "QUALI 1",
    6: "QUALI 2",
    7: "QUALI 3",
    8: "SPRINT QUALI",
    15: "RACE",
    16: "RACE",
    17: "RACE",
    18: "TIME TRIAL",
  };

  const ERS_MODE = { 0: "None", 1: "Medium", 2: "Hotlap", 3: "Overtake" };

  const COMPOUND = {
    16: { name: "Soft", letter: "S", color: "#ef4444" },
    17: { name: "Medium", letter: "M", color: "#eab308" },
    18: { name: "Hard", letter: "H", color: "#e8edf4" },
    7: { name: "Inter", letter: "I", color: "#22c55e" },
    8: { name: "Wet", letter: "W", color: "#3b82f6" },
  };

  // RPM gauge segments
  const gauge = $("sfRpmGauge");
  if (gauge) {
    for (let i = 0; i < 14; i++) {
      const s = document.createElement("span");
      gauge.appendChild(s);
    }
  }

  const hist = {
    speed: [],
    thr: [],
    brk: [],
    rpm: [],
    lap: [],
  };

  let lastData = null;
  let usingSim = false;
  let simT = 0;
  let loadedTrackModel = null;
  let loadedTrackSlug = "";
  let sessionStart = Date.now();

  function pushHist(arr, v) {
    arr.push(v);
    if (arr.length > HISTORY) arr.shift();
  }

  function formatMs(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return "—:——.———";
    const m = Math.floor(n / 60000);
    const s = Math.floor((n % 60000) / 1000);
    const milli = Math.floor(n % 1000);
    return `${m}:${String(s).padStart(2, "0")}.${String(milli).padStart(3, "0")}`;
  }

  function formatDelta(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n)) return "—";
    const sign = n > 0 ? "+" : n < 0 ? "−" : "";
    const abs = Math.abs(n) / 1000;
    return `${sign}${abs.toFixed(3)}`;
  }

  function setConn(text, cls) {
    const el = $("sfConn");
    const tx = $("sfConnText");
    if (tx) tx.textContent = text;
    if (!el) return;
    el.classList.remove("live", "waiting", "error");
    if (cls) el.classList.add(cls);
  }

  function setBarWidth(el, pct) {
    if (!el) return;
    el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  function drawSpark(canvas, series, color) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (series.length < 2) return;
    const min = Math.min(...series);
    const max = Math.max(...series);
    const span = max - min || 1;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    series.forEach((v, i) => {
      const x = (i / (series.length - 1)) * (w - 2) + 1;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function drawTelemetryChart() {
    const canvas = $("telemetryChart");
    if (!canvas) return;
    const parent = canvas.parentElement;
    const w = Math.max(100, parent.clientWidth);
    const h = Math.max(120, parent.clientHeight);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // sector lines
    [1 / 3, 2 / 3].forEach((f) => {
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(w * f, 0);
      ctx.lineTo(w * f, h);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    const series = [
      { data: hist.speed, color: "#22c55e", max: 360 },
      { data: hist.thr, color: "#3b82f6", max: 100 },
      { data: hist.brk, color: "#ef4444", max: 100 },
      { data: hist.rpm, color: "#eab308", max: 100 },
    ];

    for (const s of series) {
      if (s.data.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.8;
      s.data.forEach((v, i) => {
        const x = (i / (HISTORY - 1)) * (w - 8) + 4;
        const y = h - 8 - (Math.max(0, Math.min(1, v / s.max)) * (h - 16));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

  function slugifyTrack(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  async function ensureTrackModel(trackName) {
    const slug = slugifyTrack(trackName);
    if (!slug) {
      loadedTrackModel = null;
      return;
    }
    if (loadedTrackSlug === slug && loadedTrackModel) return;
    try {
      const res = await fetch(`${API_BASE}/track-model/${slug}`);
      if (res.ok) {
        loadedTrackModel = await res.json();
        loadedTrackSlug = slug;
      } else {
        loadedTrackModel = null;
      }
    } catch {
      loadedTrackModel = null;
    }
  }

  function drawTrack(data) {
    const canvas = $("trackCanvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const modelPts = loadedTrackModel?.points;
    const motion = data?.motion || {};
    const livePts = Array.isArray(motion.world_positions) ? motion.world_positions : null;

    let pts = modelPts?.length > 2 ? modelPts : null;
    if (!pts && livePts?.length > 2) {
      pts = livePts.map((p) => ({ x: p.x ?? p[0], z: p.z ?? p[1] ?? p[2] }));
    }

    if (!pts || pts.length < 3) {
      // fallback oval
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w * 0.38, h * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      // sector colors
      const colors = ["#a855f7", "#22c55e", "#eab308"];
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w * 0.38, h * 0.32, 0, (i * 2 * Math.PI) / 3 - Math.PI / 2, ((i + 1) * 2 * Math.PI) / 3 - Math.PI / 2);
        ctx.stroke();
      }
      // car dot
      const ang = (simT * 0.4) % (Math.PI * 2);
      const cx = w / 2 + Math.cos(ang - Math.PI / 2) * w * 0.38;
      const cy = h / 2 + Math.sin(ang - Math.PI / 2) * h * 0.32;
      ctx.fillStyle = "#22c55e";
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of pts) {
      const x = Number(p.x ?? p[0]);
      const z = Number(p.z ?? p[1] ?? p[2]);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const pad = 18;
    const sx = (w - pad * 2) / (maxX - minX || 1);
    const sz = (h - pad * 2) / (maxZ - minZ || 1);
    const scale = Math.min(sx, sz);
    const ox = (w - (maxX - minX) * scale) / 2;
    const oz = (h - (maxZ - minZ) * scale) / 2;
    const map = (p) => {
      const x = Number(p.x ?? p[0]);
      const z = Number(p.z ?? p[1] ?? p[2]);
      return [ox + (x - minX) * scale, oz + (z - minZ) * scale];
    };

    const n = pts.length;
    const s1 = Math.floor(n / 3);
    const s2 = Math.floor((2 * n) / 3);
    const segments = [
      { a: 0, b: s1, c: "#a855f7" },
      { a: s1, b: s2, c: "#22c55e" },
      { a: s2, b: n - 1, c: "#eab308" },
    ];
    for (const seg of segments) {
      ctx.strokeStyle = seg.c;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let i = seg.a; i <= seg.b; i++) {
        const [x, y] = map(pts[i]);
        if (i === seg.a) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // player marker from motion
    const playerIdx = Number(data?.player_car_index ?? 0);
    const wp = Array.isArray(motion.world_position)
      ? motion.world_position
      : Array.isArray(data?.car_motion_data)
        ? data.car_motion_data[playerIdx]
        : null;
    let px, pz;
    if (wp) {
      px = Number(wp.world_position_x ?? wp.x ?? wp[0]);
      pz = Number(wp.world_position_z ?? wp.z ?? wp[2]);
    }
    if (!Number.isFinite(px) || !Number.isFinite(pz)) {
      const idx = Math.floor((simT * 8) % n);
      const p = pts[idx];
      px = Number(p.x ?? p[0]);
      pz = Number(p.z ?? p[1] ?? p[2]);
    }
    const [mx, my] = map({ x: px, z: pz });
    ctx.fillStyle = "#22c55e";
    ctx.shadowColor = "#22c55e";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function updateInsight(data) {
    const lap = data.lap || {};
    const s1 = Number(lap.sector1_ms ?? lap.last_sector1_ms ?? 0);
    const s2 = Number(lap.sector2_ms ?? lap.last_sector2_ms ?? 0);
    const best = Number(lap.best_lap_ms ?? 0);
    const last = Number(lap.last_lap_ms ?? 0);
    const delta = last && best ? last - best : 0;

    const d1 = s1 ? (s1 - s1 * 0.992) : 0;
    const d2 = s2 ? (s2 - s2 * 0.985) : Math.max(0, delta * 0.55);
    const d3 = last && s1 && s2 ? last - s1 - s2 - (best ? best / 3 : 0) : delta * 0.2;

    const setDelta = (id, v) => {
      const el = $(id);
      if (!el) return;
      el.textContent = formatDelta(v);
      el.className = v > 40 ? "delta-neg" : v < -20 ? "delta-pos" : "";
      el.style.color = v > 40 ? "#ef4444" : v < -20 ? "#22c55e" : "#e8edf4";
    };
    setDelta("sfDeltaS1", d1);
    setDelta("sfDeltaS2", d2);
    setDelta("sfDeltaS3", d3);
    setDelta("sfDeltaTot", d1 + d2 + d3);

    const insight = $("sfInsight");
    if (insight) {
      if (d2 > 200) {
        insight.textContent =
          "You are losing time in Sector 2. Try increasing minimum corner speed mid-sector and delay braking by ~5–8 m on the entry.";
      } else if (d1 > 150) {
        insight.textContent =
          "Sector 1 is costing lap time. Focus on exit traction and earlier throttle application after the first slow corner.";
      } else if (delta > 300) {
        insight.textContent =
          `Last lap is ${formatDelta(delta)} off your best. Consistency check: match brake markers and keep tyre temps in the green window.`;
      } else if (last > 0) {
        insight.textContent =
          "Pace looks competitive. Keep ERS deploy for the main straight and protect the fronts through high-speed direction changes.";
      } else {
        insight.textContent =
          "Streaming telemetry. Complete a flying lap to unlock sector coaching and setup suggestions.";
      }
    }

    // heuristic setup suggestions from speeds / damage
    const speed = Number(data.speed ?? data.driver_inputs?.speed ?? 0);
    const cd = data.car_damage || {};
    const fw = Math.max(Number(cd.front_wing_damage_left || 0), Number(cd.front_wing_damage_right || 0));
    if ($("sfSetupFw")) $("sfSetupFw").textContent = fw > 20 ? "Repair / -1" : speed > 300 ? "-1" : "0";
    if ($("sfSetupRw")) $("sfSetupRw").textContent = speed > 310 ? "-1" : "0";
    if ($("sfSetupDiff")) $("sfSetupDiff").textContent = "65%";
    if ($("sfSetupBias")) $("sfSetupBias").textContent = "54%";
  }

  function render(data) {
    lastData = data;
    const di = data.driver_inputs || {};
    const lap = data.lap || {};
    const fuel = data.fuel || {};
    const battery = data.battery || {};
    const session = data.session || {};
    const tyres = data.tyres || {};
    const tyreDetail = data.tyre_data || {};
    const cd = data.car_damage || {};
    const participants = Array.isArray(data.participants) ? data.participants : [];
    const playerIdx = Number(data.player_car_index ?? 0);
    const player = participants.find((p) => Number(p.vehicle_idx) === playerIdx) || {};

    const speed = Number(data.speed ?? di.speed ?? 0);
    const throttle = Math.max(0, Math.min(1, Number(data.throttle ?? di.throttle ?? 0)));
    const brake = Math.max(0, Math.min(1, Number(data.brake ?? di.brake ?? 0)));
    const rpm = Number(di.engine_rpm ?? data.engine_rpm ?? 0);
    const rpmPct = (rpm / RPM_MAX) * 100;
    const gearVal = Number(data.gear ?? di.gear ?? 0);
    const drsOn = Number(di.drs ?? data.drs ?? 0) === 1;

    const fuelL = Number(fuel.in_tank || 0);
    const fuelCap = Number(fuel.capacity || 110);
    const fuelPct = fuelCap > 0 ? (fuelL / fuelCap) * 100 : 0;
    const fuelKg = fuelL * FUEL_KG_PER_L;
    const ersPct = Math.max(0, Math.min(100, Number(battery.ers_store_pct ?? 0) * (Number(battery.ers_store_pct) <= 1 ? 100 : 1)));
    const ersMode = Number(battery.ers_deploy_mode ?? 1);
    const ersMj = (ersPct / 100) * 4;

    // history
    pushHist(hist.speed, speed);
    pushHist(hist.thr, throttle * 100);
    pushHist(hist.brk, brake * 100);
    pushHist(hist.rpm, rpmPct);
    pushHist(hist.lap, Number(lap.current_ms || 0) || hist.lap[hist.lap.length - 1] || 0);

    // header / session
    if ($("sfSession")) {
      $("sfSession").textContent =
        SESSION_TYPE_LABELS[Number(session.session_type ?? 0)] || "SESSION";
    }
    const elapsed = Date.now() - sessionStart;
    const hh = String(Math.floor(elapsed / 3600000)).padStart(2, "0");
    const mm = String(Math.floor((elapsed % 3600000) / 60000)).padStart(2, "0");
    const ss = String(Math.floor((elapsed % 60000) / 1000)).padStart(2, "0");
    if ($("sfSessionTime")) $("sfSessionTime").textContent = `${hh}:${mm}:${ss}`;

    const name = player.name || player.driver_name || "M. Driver";
    if ($("sfDriverName")) $("sfDriverName").textContent = name;
    if ($("sfCarNum")) $("sfCarNum").textContent = String(player.race_number ?? playerIdx + 1);
    if ($("sfUserInitial")) $("sfUserInitial").textContent = String(name).trim().charAt(0).toUpperCase() || "M";

    // metrics
    if ($("sfLapTime")) $("sfLapTime").textContent = formatMs(lap.current_ms);
    const best = Number(lap.best_lap_ms || 0);
    const last = Number(lap.last_lap_ms || 0);
    const deltaEl = $("sfLapDelta");
    if (deltaEl) {
      if (last && best) {
        const d = last - best;
        deltaEl.textContent = formatDelta(d);
        deltaEl.className = d <= 0 ? "delta-pos" : "delta-neg";
      } else {
        deltaEl.textContent = usingSim ? "−0.842" : "—";
        deltaEl.className = "delta-pos";
      }
    }
    if ($("sfBestLap")) $("sfBestLap").textContent = formatMs(best || (usingSim ? 89015 : 0));

    const pos = Number(player.race_position ?? data.position ?? 0);
    const total = participants.length || Number(session.num_cars || 20);
    if ($("sfPos")) $("sfPos").textContent = pos || (usingSim ? "8" : "—");
    if ($("sfPosTotal")) $("sfPosTotal").textContent = total || "20";

    if ($("sfSpeed")) $("sfSpeed").textContent = String(Math.round(speed));
    const drsEl = $("sfDrs");
    if (drsEl) {
      drsEl.textContent = drsOn ? "DRS Open" : "DRS Closed";
      drsEl.style.color = drsOn ? "#22c55e" : "#5c6573";
    }

    if ($("sfThrPct")) $("sfThrPct").textContent = `${Math.round(throttle * 100)}%`;
    if ($("sfBrkPct")) $("sfBrkPct").textContent = `${Math.round(brake * 100)}%`;
    setBarWidth($("sfThrBar"), throttle * 100);
    setBarWidth($("sfBrkBar"), brake * 100);

    if ($("sfGear")) {
      $("sfGear").textContent = gearVal === 0 ? "N" : gearVal < 0 ? "R" : String(gearVal);
    }
    if ($("sfRpm")) $("sfRpm").textContent = String(Math.round(rpm));
    if (gauge) {
      const on = Math.round((rpmPct / 100) * 14);
      [...gauge.children].forEach((el, i) => el.classList.toggle("on", i < on));
    }

    // chart live vals
    if ($("sfChartSpeed")) $("sfChartSpeed").textContent = String(Math.round(speed));
    if ($("sfChartThr")) $("sfChartThr").textContent = String(Math.round(throttle * 100));
    if ($("sfChartBrk")) $("sfChartBrk").textContent = String(Math.round(brake * 100));
    if ($("sfChartRpm")) $("sfChartRpm").textContent = String(Math.round(rpm));

    // sectors
    if ($("sfS1")) $("sfS1").textContent = formatMs(lap.sector1_ms || lap.last_sector1_ms || (usingSim ? 28213 : 0));
    if ($("sfS2")) $("sfS2").textContent = formatMs(lap.sector2_ms || lap.last_sector2_ms || (usingSim ? 32546 : 0));
    if ($("sfS3")) $("sfS3").textContent = formatMs(lap.sector3_ms || lap.last_sector3_ms || (usingSim ? 28983 : 0));
    if ($("sfLapNum")) {
      const cur = Number(lap.current_lap_num || 0);
      const tot = Number(session.total_laps || 0);
      $("sfLapNum").textContent = tot ? `${cur} / ${tot}` : String(cur || "—");
    }

    // tyres
    const surf = Array.isArray(tyres.surface_temp) ? tyres.surface_temp : [92, 93, 90, 91];
    const wear = Array.isArray(tyres.wear) ? tyres.wear : Array.isArray(cd.tyres_damage) ? cd.tyres_damage : [18, 19, 21, 20];
    for (const corner of ["fl", "fr", "rl", "rr"]) {
      const idx = TYRE_CORNERS[corner];
      const temp = Math.round(surf[idx] || 0);
      const w = Math.round(wear[idx] || 0);
      const cap = corner.charAt(0).toUpperCase() + corner.charAt(1);
      if ($(`sfTyre${cap}`)) $(`sfTyre${cap}`).textContent = `${temp}°C`;
      if ($(`sfWear${cap}`)) $(`sfWear${cap}`).textContent = `Wear ${w}%`;
    }
    const compoundId = tyreDetail.tyre_compound_visual ?? tyreDetail.tyre_compound_actual ?? 17;
    const comp = COMPOUND[compoundId] || { name: "Medium", letter: "M" };
    if ($("sfCompound")) $("sfCompound").textContent = `${comp.name} · ${tyreDetail.tyre_age_laps ?? 0}L`;

    // fuel / ers
    if ($("sfFuelKg")) $("sfFuelKg").textContent = `${fuelKg.toFixed(1)} kg`;
    setBarWidth($("sfFuelBar"), fuelPct || (usingSim ? 33 : 0));
    if ($("sfErsMode")) $("sfErsMode").textContent = ERS_MODE[ersMode] || "Medium";
    if ($("sfErsMj")) $("sfErsMj").textContent = `${ersMj.toFixed(1)} / 4.0 MJ`;
    setBarWidth($("sfErsBar"), ersPct || (usingSim ? 72 : 0));
    if ($("sfSidebarErs")) $("sfSidebarErs").textContent = `${Math.round(ersPct || (usingSim ? 72 : 0))}%`;
    setBarWidth($("sfSidebarErsBar"), ersPct || (usingSim ? 72 : 0));

    updateInsight(data);
    drawSpark($("sfLapSpark"), hist.lap.length ? hist.lap.map((v, i, a) => a[0] ? v - a[0] : 0) : hist.speed, "#a855f7");
    drawSpark($("sfSpeedSpark"), hist.speed, "#22c55e");
    drawTelemetryChart();

    // 3D live damage / temps
    if (window.__chassis3d) {
      const brakesTemp = Array.isArray(tyres.brakes_temp) ? tyres.brakes_temp : [420, 410, 450, 440];
      window.__chassis3d.applyDamage({
        frontWing: Math.max(Number(cd.front_wing_damage_left || 0), Number(cd.front_wing_damage_right || 0)),
        rearWing: Number(cd.rear_wing_damage || 0),
        floor: Number(cd.floor_damage || cd.engine_damage || 0),
        engine: Number(cd.engine_damage || 0),
        gearbox: Number(cd.gearbox_damage || 0),
        tyreFL: surf[TYRE_FL] || 0,
        tyreFR: surf[TYRE_FR] || 0,
        tyreRL: surf[TYRE_RL] || 0,
        tyreRR: surf[TYRE_RR] || 0,
        brakeFL: brakesTemp[TYRE_FL] || 0,
        brakeFR: brakesTemp[TYRE_FR] || 0,
        brakeRL: brakesTemp[TYRE_RL] || 0,
        brakeRR: brakesTemp[TYRE_RR] || 0,
      });
    }

    const trackName = String(session.track_name || "Shanghai");
    void ensureTrackModel(trackName).then(() => drawTrack(data));
  }

  // ─── Simulated stream when WS is idle ─────────────────────────────────────
  function makeSimFrame(t) {
    const thr = Math.max(0, Math.min(1, 0.55 + Math.sin(t * 1.3) * 0.4));
    const brk = Math.max(0, Math.min(1, Math.max(0, Math.sin(t * 1.3 + Math.PI) * 0.85)));
    const speed = 180 + thr * 140 - brk * 90 + Math.sin(t * 0.4) * 12;
    const rpm = 7000 + thr * 5000 - brk * 2500;
    const gear = brk > 0.5 ? 4 : thr > 0.85 ? 8 : thr > 0.55 ? 7 : 6;
    const lapMs = (t * 1000) % 90000;
    return {
      speed,
      throttle: thr,
      brake: brk,
      gear,
      player_car_index: 0,
      driver_inputs: { speed, throttle: thr, brake: brk, gear, engine_rpm: rpm, drs: speed > 300 ? 1 : 0 },
      lap: {
        current_ms: lapMs,
        best_lap_ms: 89015,
        last_lap_ms: 89742,
        current_lap_num: 12,
        sector1_ms: 28213,
        sector2_ms: 32546,
        sector3_ms: 28983,
      },
      fuel: { in_tank: 49.2, capacity: 110, remaining_laps: 18 },
      battery: { ers_store_pct: 0.72, ers_deploy_mode: 1 },
      session: { session_type: 2, track_name: "Shanghai", total_laps: 56, num_cars: 20 },
      tyres: {
        surface_temp: [98, 101, 94, 96],
        wear: [21, 22, 18, 19],
        brakes_temp: [520, 510, 560, 545],
      },
      tyre_data: { tyre_compound_visual: 17, tyre_age_laps: 8 },
      car_damage: {
        front_wing_damage_left: 4,
        front_wing_damage_right: 6,
        rear_wing_damage: 2,
        engine_damage: 3,
        gearbox_damage: 1,
        tyres_damage: [21, 22, 18, 19],
      },
      participants: [{ vehicle_idx: 0, name: "M. Rujan", race_number: 12, race_position: 8, team_id: 0 }],
    };
  }

  let simTimer = null;
  function startSim() {
    if (simTimer) return;
    usingSim = true;
    setConn("Simulated", "waiting");
    simTimer = setInterval(() => {
      simT += 0.05;
      render(makeSimFrame(simT));
    }, 50);
  }

  function stopSim() {
    if (simTimer) {
      clearInterval(simTimer);
      simTimer = null;
    }
    usingSim = false;
  }

  // ─── WebSocket ────────────────────────────────────────────────────────────
  function connectWs() {
    let ws;
    try {
      ws = new WebSocket(WS_URL);
    } catch {
      startSim();
      return;
    }
    setConn("Connecting…", "waiting");
    const fallback = setTimeout(() => {
      if (!lastData) startSim();
    }, 2500);

    ws.addEventListener("open", () => {
      setConn("Connected", "live");
    });
    ws.addEventListener("message", (ev) => {
      try {
        const data = JSON.parse(ev.data);
        const uid = Number(data?.session_uid || 0);
        if (uid || data.speed != null || data.driver_inputs) {
          clearTimeout(fallback);
          stopSim();
          setConn("Connected", "live");
          render(data);
        }
      } catch {
        /* ignore */
      }
    });
    ws.addEventListener("close", () => {
      setConn("Reconnecting…", "waiting");
      startSim();
      setTimeout(connectWs, 2000);
    });
    ws.addEventListener("error", () => {
      setConn("Offline · sim", "error");
      startSim();
    });
  }

  $("sfViewSetup")?.addEventListener("click", () => {
    document.getElementById("ai")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  window.addEventListener("resize", () => {
    drawTelemetryChart();
    if (lastData) drawTrack(lastData);
  });

  // boot with sim immediately for a filled UI, then upgrade to live WS
  startSim();
  connectWs();
})();
