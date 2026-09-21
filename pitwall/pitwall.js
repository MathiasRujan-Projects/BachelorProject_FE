// ─── Three.js chassis panel ────────────────────────────────────────────────────
// Loaded as a classic script (not ESM) via a dynamic import at startup.
// pitwall.js is loaded as a plain <script>, so we kick off the ESM chassis
// module via import() and store the instance in window.__chassis3d.

(async () => {
  try {
    const mod = await import('./chassis3d.js');
    const canvas = document.getElementById('chassis3dCanvas');
    if (!canvas) return;
    const chassis = new mod.Chassis3D(canvas);
    window.__chassis3d = chassis;

    // Try to load the GLB from the pitwall folder
    // Try candidate filenames in order
    const GLB_CANDIDATES = [
      './f1_2026.glb',
      './fia_f1_2026_car.glb',
      './f1_2026_audi_fom.glb',
    ];
    const statusEl = document.getElementById('chassis3dStatus');
    const overlay   = document.getElementById('chassis3dOverlay');
    const ctrlsEl   = document.getElementById('chassis3dControls');
    const wrap2d    = document.getElementById('chassis2dWrap');

    async function findGlb() {
      for (const url of GLB_CANDIDATES) {
        try {
          const r = await fetch(url, { method: 'HEAD' });
          if (r.ok) return url;
        } catch { /* skip */ }
      }
      return null;
    }

    if (statusEl) statusEl.textContent = 'Loading 3D model…';
    const glbUrl = await findGlb();
    if (!glbUrl) {
      if (statusEl) statusEl.textContent = 'Place fia_f1_2026_car.glb in pitwall/ to enable 3D';
      if (wrap2d) wrap2d.style.display = '';
      return;
    }
    chassis.load(glbUrl).then((names) => {
      console.log('[Chassis3D] Mesh names:', names);
      if (overlay) overlay.style.display = 'none';
      if (ctrlsEl) ctrlsEl.hidden = false;
      if (wrap2d)  wrap2d.style.display = 'none';

      const rotateBtn = document.getElementById('chassis3dRotateBtn');
      const resetBtn  = document.getElementById('chassis3dResetBtn');
      if (rotateBtn) {
        let rotating = true;
        rotateBtn.addEventListener('click', () => {
          rotating = !rotating;
          chassis.setAutoRotate(rotating);
          rotateBtn.textContent = rotating ? '⟳ AUTO' : '⟳ OFF';
        });
      }
      if (resetBtn) {
        resetBtn.addEventListener('click', () => chassis.reset());
      }
    }).catch((err) => {
      console.warn('[Chassis3D] GLB load failed — falling back to 2D schematic:', err.message);
      if (statusEl) statusEl.textContent = 'Place fia_f1_2026_car.glb in pitwall/ to enable 3D';
      if (wrap2d)  { wrap2d.style.display = ''; }
    });
  } catch (err) {
    console.warn('[Chassis3D] Module load failed:', err);
  }
})();

// ─────────────────────────────────────────────────────────────────────────────

(() => {
  const WS_URL = "ws://localhost:8000/ws";
  const API_BASE = "http://localhost:8000";
  const RPM_MAX = 15000;
  const FUEL_KG_PER_L = 0.74;

  const $ = (id) => document.getElementById(id);
  const statusEl = $("pwStatus");
  const trackCanvas = $("pwTrackMap");
  const trackCtx = trackCanvas ? trackCanvas.getContext("2d") : null;
  const trackDotsSvg = $("pwTrackDots");

  const SESSION_TYPE_LABELS = {
    1: "P1",
    2: "P2",
    3: "P3",
    4: "P",
    5: "Q1",
    6: "Q2",
    7: "Q3",
    8: "SQ",
    15: "RACE",
    16: "RACE",
    17: "RACE",
    18: "TIME TRIAL",
  };

  const TEAM_NAMES = {
    0: "Mercedes",
    1: "Ferrari",
    2: "Red Bull",
    3: "Williams",
    4: "Aston Martin",
    5: "Alpine",
    6: "RB",
    7: "Haas",
    8: "McLaren",
    9: "Sauber",
  };

  const TEAM_COLORS = {
    0: "#00D2BE",
    1: "#E80020",
    2: "#3671C6",
    3: "#64C4FF",
    4: "#229971",
    5: "#0093CC",
    6: "#6692FF",
    7: "#B6BABD",
    8: "#FF8000",
    9: "#52E252",
  };

  const COMPOUND = {
    soft: { letter: "S", name: "Soft", color: "#ff1e2d" },
    medium: { letter: "M", name: "Medium", color: "#ffd23f" },
    hard: { letter: "H", name: "Hard", color: "#e8eaed" },
    intermediate: { letter: "I", name: "Intermediate", color: "#18d35a" },
    wet: { letter: "W", name: "Wet", color: "#2e9bff" },
  };

  const TYRE_RL = 0;
  const TYRE_RR = 1;
  const TYRE_FL = 2;
  const TYRE_FR = 3;
  const TYRE_CORNERS = { fl: TYRE_FL, fr: TYRE_FR, rl: TYRE_RL, rr: TYRE_RR };

  let loadedTrackModel = null;
  let loadedTrackSlug = "";
  let lastData = null;

  function asMs(ms) {
    const n = Number(ms);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  }

  function formatMs(ms) {
    const total = asMs(ms);
    const m = Math.floor(total / 60000);
    const s = Math.floor((total % 60000) / 1000);
    const msPart = total % 1000;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(msPart).padStart(3, "0")}`;
  }

  function normalizeTeamId(teamId) {
    const id = Number(teamId);
    if (id >= 185 && id <= 194) return id - 185;
    return id;
  }

  function resolveTyreCompound(compoundId) {
    const c = Number(compoundId);
    const visual = { 16: "soft", 17: "medium", 18: "hard", 7: "intermediate", 8: "wet" };
    return visual[c] || "medium";
  }

  function driverCode(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0] || "—";
    const letters = surname.replace(/[^A-Za-z]/g, "").toUpperCase();
    return letters.length >= 3 ? letters.slice(0, 3) : letters.padEnd(3, "·");
  }

  function formatGap(ms, position) {
    if (Number(position) === 1) return "Leader";
    const total = Math.max(0, Number(ms || 0));
    if (total >= 60000) {
      const mins = Math.floor(total / 60000);
      const secs = ((total % 60000) / 1000).toFixed(3).padStart(6, "0");
      return `+${mins}:${secs}`;
    }
    return `+${(total / 1000).toFixed(3)}`;
  }

  function tempColor(temp) {
    const t = Number(temp);
    if (t >= 105) return "#ff1e2d";
    if (t >= 90) return "#ffd23f";
    return "#18d35a";
  }

  function damageStatus(pct) {
    const v = Number(pct || 0);
    if (v >= 50) return { text: `${v}%`, color: "#ff1e2d" };
    if (v >= 15) return { text: `${v}%`, color: "#ffd23f" };
    return { text: v > 0 ? `${v}%` : "OK", color: "#18d35a" };
  }

  function slugifyTrack(name) {
    return String(name || "")
      .toLowerCase()
      .replaceAll(" ", "_")
      .replaceAll("(", "")
      .replaceAll(")", "");
  }

  async function ensureTrackModel(trackName) {
    const slug = slugifyTrack(trackName);
    if (!slug || slug === "unknown") {
      loadedTrackModel = null;
      loadedTrackSlug = "";
      return;
    }
    if (loadedTrackSlug === slug && loadedTrackModel) return;
    try {
      const res = await fetch(`${API_BASE}/track-model/${slug}`);
      const payload = await res.json();
      if (payload?.points?.length > 2) {
        loadedTrackModel = payload;
        loadedTrackSlug = slug;
      } else {
        loadedTrackModel = null;
        loadedTrackSlug = slug;
      }
    } catch {
      loadedTrackModel = null;
    }
  }

  function resizeTrackCanvas() {
    if (!trackCanvas || !trackCtx) return;
    const rect = trackCanvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    if (trackCanvas.width !== w || trackCanvas.height !== h) {
      trackCanvas.width = w;
      trackCanvas.height = h;
    }
  }

  function drawTrack(data) {
    if (!trackCtx || !trackCanvas) return;
    resizeTrackCanvas();
    const w = trackCanvas.width;
    const h = trackCanvas.height;
    trackCtx.clearRect(0, 0, w, h);
    trackCtx.fillStyle = "#0a0b0d";
    trackCtx.fillRect(0, 0, w, h);

    const session = data.session || {};
    const trackMap = data.track_map || {};
    const livePts = trackMap.points || [];
    const modelPts = loadedTrackModel?.points;
    const source = modelPts?.length > 2 ? modelPts : livePts;

    if (!source || source.length < 2) {
      trackCtx.fillStyle = "#6b7077";
      trackCtx.font = "14px JetBrains Mono";
      trackCtx.textAlign = "center";
      trackCtx.fillText("Calibrating circuit map…", w / 2, h / 2);
      trackCtx.textAlign = "start";
      if (trackDotsSvg) trackDotsSvg.innerHTML = "";
      return;
    }

    const xs = source.map((p) => Number(p.x));
    const zs = source.map((p) => Number(p.z));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const pad = 24;
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);

    function toScreen(p) {
      const x = pad + (Number(p.x) - minX) * scale;
      const y = h - pad - (Number(p.z) - minZ) * scale;
      return { x, y };
    }

    trackCtx.strokeStyle = "#2a2f36";
    trackCtx.lineWidth = 14;
    trackCtx.lineJoin = "round";
    trackCtx.beginPath();
    source.forEach((p, i) => {
      const s = toScreen(p);
      if (i === 0) trackCtx.moveTo(s.x, s.y);
      else trackCtx.lineTo(s.x, s.y);
    });
    trackCtx.stroke();

    trackCtx.strokeStyle = "#565b61";
    trackCtx.lineWidth = 2;
    trackCtx.setLineDash([4, 8]);
    trackCtx.beginPath();
    source.forEach((p, i) => {
      const s = toScreen(p);
      if (i === 0) trackCtx.moveTo(s.x, s.y);
      else trackCtx.lineTo(s.x, s.y);
    });
    trackCtx.stroke();
    trackCtx.setLineDash([]);

    const trackLen = Number(session.track_length_m || 0);
    const participants = Array.isArray(data.participants) ? data.participants : [];
    const compounds = Array.isArray(data.cars_compounds) ? data.cars_compounds : [];
    const compoundByIdx = new Map(compounds.map((c) => [Number(c.index), Number(c.tyre_compound_visual)]));
    const participantByIdx = new Map(participants.map((p) => [Number(p.vehicle_idx), p]));
    const playerIdx = Number(data.player_car_index ?? 0);
    const cars = (Array.isArray(data.cars_progress) ? data.cars_progress : [])
      .filter((c) => Number(c.position) > 0 && Number(c.result_status) >= 2)
      .sort((a, b) => Number(a.position) - Number(b.position));

    const dots = [];
    for (const car of cars) {
      const idx = Number(car.index);
      const dist = Number(car.lap_distance_m || 0);
      let pt = source[0];
      if (trackLen > 0 && source.length > 1) {
        const t = Math.max(0, Math.min(1, dist / trackLen));
        const pos = t * (source.length - 1);
        const i0 = Math.floor(pos);
        const i1 = Math.min(source.length - 1, i0 + 1);
        const f = pos - i0;
        pt = {
          x: source[i0].x + (source[i1].x - source[i0].x) * f,
          z: source[i0].z + (source[i1].z - source[i0].z) * f,
        };
      }
      const scr = toScreen(pt);
      const p = participantByIdx.get(idx) || {};
      const teamId = normalizeTeamId(p.team_id);
      const color = TEAM_COLORS[teamId] || "#6b7280";
      const isPlayer = idx === playerIdx;
      dots.push({ scr, color, isPlayer, num: p.race_number || idx + 1 });
    }

    for (const d of dots) {
      trackCtx.beginPath();
      trackCtx.fillStyle = d.color;
      trackCtx.strokeStyle = d.isPlayer ? "#ffffff" : "rgba(255,255,255,0.7)";
      trackCtx.lineWidth = d.isPlayer ? 2.5 : 1.5;
      trackCtx.arc(d.scr.x, d.scr.y, d.isPlayer ? 8 : 5, 0, Math.PI * 2);
      trackCtx.fill();
      trackCtx.stroke();
    }

    if (trackDotsSvg) {
      trackDotsSvg.innerHTML = dots
        .map(
          (d) =>
            `<text x="${(d.scr.x / w) * 1000}" y="${(d.scr.y / h) * 600 + 4}" text-anchor="middle" font-family="Chakra Petch" font-size="11" font-weight="700" fill="#e8eaed">${d.num}</text>`
        )
        .join("");
    }
  }

  function updateOrderBoard(data) {
    const list = $("pwOrderList");
    if (!list) return;
    const participants = Array.isArray(data.participants) ? data.participants : [];
    const compounds = Array.isArray(data.cars_compounds) ? data.cars_compounds : [];
    const compoundByIdx = new Map(compounds.map((c) => [Number(c.index), Number(c.tyre_compound_visual)]));
    const participantByIdx = new Map(participants.map((p) => [Number(p.vehicle_idx), p]));
    const playerIdx = Number(data.player_car_index ?? 0);
    const rows = (Array.isArray(data.cars_progress) ? data.cars_progress : [])
      .filter((c) => Number(c.position) > 0 && Number(c.result_status) >= 2)
      .sort((a, b) => Number(a.position) - Number(b.position));

    if (!rows.length) {
      list.innerHTML =
        '<div style="padding:8px 10px;font-size:11px;color:#565b61;">Waiting for session data…</div>';
      return;
    }

    list.innerHTML = rows
      .map((car) => {
        const idx = Number(car.index);
        const participant = participantByIdx.get(idx) || {};
        const teamId = normalizeTeamId(participant.team_id);
        const fg = TEAM_COLORS[teamId] || "#e8eaed";
        const pos = Number(car.position);
        const compoundKey = resolveTyreCompound(compoundByIdx.get(idx));
        const comp = COMPOUND[compoundKey] || COMPOUND.medium;
        const bg = idx === playerIdx ? "rgba(255,30,45,0.08)" : "transparent";
        const posColor = pos === 1 ? "#ffd23f" : "#e8eaed";
        return `<div style="display:grid;grid-template-columns:22px 1fr auto 16px;align-items:center;gap:8px;padding:4px 10px;border-bottom:1px solid #13161a;background:${bg};">
          <span style="font-size:11px;font-weight:700;color:${posColor};">${pos}</span>
          <span style="font-family:'Chakra Petch',sans-serif;font-size:12px;font-weight:600;letter-spacing:1px;color:${fg};">${driverCode(participant.name)}</span>
          <span style="font-size:10px;color:#8a9098;font-variant-numeric:tabular-nums;">${formatGap(car.delta_to_leader_ms, pos)}</span>
          <span style="width:13px;height:13px;border-radius:50%;background:${comp.color};display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:800;color:#0a0b0d;">${comp.letter}</span>
        </div>`;
      })
      .join("");
  }

  function setBar(el, pct) {
    if (!el) return;
    const v = Math.max(0, Math.min(100, pct));
    if (el.id === "pwRpmBar" || el.id === "pwErsBar" || el.id === "pwFuelBar") {
      el.style.width = `${v}%`;
    } else {
      el.style.height = `${v}%`;
    }
  }

  function setDeployMode(mode) {
    const modes = [
      { id: "pwModeOff", active: mode === 0 },
      { id: "pwModeBal", active: mode === 1 || mode === 2 },
      { id: "pwModeOvt", active: mode === 3 },
    ];
    for (const m of modes) {
      const btn = $(m.id);
      if (!btn) continue;
      if (m.active) {
        btn.style.border = "1px solid #2e9bff";
        btn.style.background = "rgba(46,155,255,0.15)";
        btn.style.color = "#2e9bff";
      } else {
        btn.style.border = "1px solid #23272d";
        btn.style.background = "#111316";
        btn.style.color = "#565b61";
      }
    }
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
    const steer = Math.max(-1, Math.min(1, Number(di.steer ?? 0)));
    const rpm = Number(di.engine_rpm ?? 0);
    const rpmPct = (rpm / RPM_MAX) * 100;
    const gearVal = Number(data.gear ?? di.gear ?? 0);
    const drsOn = Number(di.drs ?? 0) === 1;

    const teamId = normalizeTeamId(player.team_id);
    const teamName = TEAM_NAMES[teamId] || `Team ${teamId}`;
    const trackName = String(session.track_name || "Unknown");
    const totalLaps = Number(session.total_laps || 0);
    const currentLap = Number(lap.current_lap_num || 0);
    const fuelL = Number(fuel.in_tank || 0);
    const fuelCap = Number(fuel.capacity || 0);
    const fuelPct = fuelCap > 0 ? (fuelL / fuelCap) * 100 : 0;
    const fuelKg = fuelL * FUEL_KG_PER_L;
    const ersPct = Math.max(0, Math.min(100, Number(battery.ers_store_pct ?? 0) * 100));

    document.documentElement.style.setProperty("--pw-glow", "#18d35a");

    if ($("pwTeamName")) $("pwTeamName").textContent = teamName.toUpperCase();
    if ($("pwRaceName")) $("pwRaceName").textContent = trackName.toUpperCase();
    if ($("pwSessionLabel")) {
      $("pwSessionLabel").textContent =
        SESSION_TYPE_LABELS[Number(session.session_type ?? 0)] || "SESSION";
    }
    if ($("pwClock")) $("pwClock").textContent = formatMs(lap.current_ms);
    if ($("pwLap")) {
      $("pwLap").textContent =
        totalLaps > 0 ? `${currentLap || "—"} / ${totalLaps}` : String(currentLap || "—");
    }
    if ($("pwPlayerNum")) $("pwPlayerNum").textContent = String(player.race_number ?? playerIdx + 1);

    if ($("pwSpeed")) $("pwSpeed").textContent = String(Math.round(speed));
    if ($("pwGear")) {
      $("pwGear").textContent = gearVal === 0 ? "N" : gearVal < 0 ? "R" : String(gearVal);
    }
    if ($("pwRpm")) $("pwRpm").textContent = String(Math.round(rpmPct));
    setBar($("pwRpmBar"), rpmPct);
    setBar($("pwThrottleBar"), throttle * 100);
    setBar($("pwBrakeBar"), brake * 100);
    if ($("pwThrottleText")) $("pwThrottleText").textContent = `${Math.round(throttle * 100)}%`;
    if ($("pwBrakeText")) $("pwBrakeText").textContent = `${Math.round(brake * 100)}%`;

    const steerDeg = Math.round(steer * 90);
    if ($("pwSteerDeg")) $("pwSteerDeg").textContent = String(steerDeg);
    const steerLine = $("pwSteerLine");
    if (steerLine) steerLine.setAttribute("transform", `rotate(${steerDeg} 85 88)`);

    const drsActive = $("pwDrsActive");
    const drsInactive = $("pwDrsInactive");
    if (drsActive && drsInactive) {
      drsActive.style.display = drsOn ? "flex" : "none";
      drsInactive.style.display = drsOn ? "none" : "flex";
    }

    const compoundKey = resolveTyreCompound(
      tyreDetail.tyre_compound_visual ?? tyreDetail.tyre_compound_actual
    );
    const comp = COMPOUND[compoundKey] || COMPOUND.medium;
    const badge = $("pwCompBadge");
    if (badge) badge.style.background = comp.color;
    if ($("pwCompLetter")) $("pwCompLetter").textContent = comp.letter;
    if ($("pwCompName")) $("pwCompName").textContent = comp.name.toUpperCase();
    if ($("pwStintAge")) $("pwStintAge").textContent = String(tyreDetail.tyre_age_laps ?? 0);

    const surf = Array.isArray(tyres.surface_temp) ? tyres.surface_temp : [0, 0, 0, 0];
    for (const corner of ["fl", "fr", "rl", "rr"]) {
      const temp = Math.round(surf[TYRE_CORNERS[corner]] || 0);
      const rect = $(`pwTyre${corner.charAt(0).toUpperCase()}${corner.charAt(1)}`);
      const label = $(`pwTyre${corner.charAt(0).toUpperCase()}${corner.charAt(1)}Temp`);
      if (rect) rect.setAttribute("fill", tempColor(temp));
      if (label) label.textContent = String(temp);
    }

    const fwDmg = Math.max(Number(cd.front_wing_damage_left || 0), Number(cd.front_wing_damage_right || 0));
    const rwDmg = Number(cd.rear_wing_damage || 0);
    const engDmg = Number(cd.engine_damage || 0);
    const gbxDmg = Number(cd.gearbox_damage || 0);
    const zones = {
      floor: "#18d35a",
      fw: fwDmg >= 50 ? "#ff1e2d" : fwDmg >= 15 ? "#ffd23f" : "#18d35a",
      rw: rwDmg >= 50 ? "#ff1e2d" : rwDmg >= 15 ? "#ffd23f" : "#18d35a",
      fl: tempColor(surf[TYRE_FL]),
      fr: tempColor(surf[TYRE_FR]),
      rl: tempColor(surf[TYRE_RL]),
      rr: tempColor(surf[TYRE_RR]),
    };
    for (const [k, v] of Object.entries(zones)) {
      document.documentElement.style.setProperty(`--pw-zone-${k}`, v);
    }

    const setDmg = (id, pct) => {
      const el = $(id);
      if (!el) return;
      const s = damageStatus(pct);
      el.textContent = s.text;
      el.style.color = s.color;
    };
    setDmg("pwDmgFw", fwDmg);
    setDmg("pwDmgRw", rwDmg);
    setDmg("pwDmgEng", engDmg);
    setDmg("pwDmgGbx", gbxDmg);

    if ($("pwErsPct")) $("pwErsPct").textContent = String(Math.round(ersPct));
    setBar($("pwErsBar"), ersPct);
    if ($("pwFuelKg")) $("pwFuelKg").textContent = fuelKg.toFixed(1);
    setBar($("pwFuelBar"), fuelPct);
    if ($("pwFuelLaps")) $("pwFuelLaps").textContent = Number(fuel.remaining_laps || 0).toFixed(1);
    if ($("pwFuelDelta")) $("pwFuelDelta").textContent = "—";

    setDeployMode(Number(battery.ers_deploy_mode ?? 0));
    updateOrderBoard(data);

    // ── 3D chassis damage coloring ──────────────────────────────────────────
    if (window.__chassis3d) {
      const brakesTemp = Array.isArray(tyres.brakes_temp) ? tyres.brakes_temp : [0, 0, 0, 0];
      window.__chassis3d.applyDamage({
        // Structural damage (0-100 %)
        frontWing:  Math.max(Number(cd.front_wing_damage_left || 0), Number(cd.front_wing_damage_right || 0)),
        rearWing:   Number(cd.rear_wing_damage || 0),
        floor:      Number(cd.engine_damage || 0),
        engine:     Number(cd.engine_damage || 0),
        gearbox:    Number(cd.gearbox_damage || 0),
        // Tyre surface temps (°C)
        tyreFL:     surf[TYRE_CORNERS.fl] || 0,
        tyreFR:     surf[TYRE_CORNERS.fr] || 0,
        tyreRL:     surf[TYRE_CORNERS.rl] || 0,
        tyreRR:     surf[TYRE_CORNERS.rr] || 0,
        // Brake temps (°C) — same index order as tyres: RL=0, RR=1, FL=2, FR=3
        brakeFL:    brakesTemp[TYRE_CORNERS.fl] || 0,
        brakeFR:    brakesTemp[TYRE_CORNERS.fr] || 0,
        brakeRL:    brakesTemp[TYRE_CORNERS.rl] || 0,
        brakeRR:    brakesTemp[TYRE_CORNERS.rr] || 0,
      });
    }
    void ensureTrackModel(trackName).then(() => drawTrack(data));
  }

  function setStatus(text, cls) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.remove("live", "waiting", "error");
    if (cls) statusEl.classList.add(cls);
  }

  function updateConnectionStatus(data) {
    const uid = Number(data?.session_uid || 0);
    const speed = Number(data?.speed || 0);
    if (uid !== 0 || speed > 0) {
      setStatus("Live telemetry", "live");
      return;
    }
    setStatus("Waiting for game UDP", "waiting");
  }

  function connect() {
    const ws = new WebSocket(WS_URL);
    ws.addEventListener("open", () => {
      updateConnectionStatus({ session_uid: 0, speed: 0 });
    });
    ws.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(event.data);
        render(payload);
        updateConnectionStatus(payload);
      } catch (err) {
        console.error("Invalid telemetry payload", err);
      }
    });
    ws.addEventListener("close", () => {
      setStatus("Reconnecting…", "waiting");
      setTimeout(connect, 1000);
    });
    ws.addEventListener("error", () => ws.close());
  }

  window.addEventListener("resize", () => {
    if (lastData) drawTrack(lastData);
  });

  connect();
})();
