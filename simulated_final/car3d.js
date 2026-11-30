/**
 * car3d.js — fixed-camera 3D car for the race control view.
 *
 *   const car = new RaceCar3D(canvas);
 *   await car.load("../3dModel/fia_f1_2026_car.glb");
 *   car.update({ tyreWear: { FL: 24, ... }, damage: { frontWingR: 32, ... }, speed: 284, compound: 16 });
 *
 * Any damage value that increases triggers a camera fly-in to that part, a glow pulse,
 * and a fly-back to the base view where the part keeps its steady damage colour.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Mesh groups from tools/glb-inspector.html (fia_f1_2026_car.glb).
const MESH_EXACT = {
  frontWing: ["Object_127", "Object_165", "Object_168", "Object_351"],
  rearWing: ["Object_35", "Object_37", "Object_106", "Object_108", "Object_342", "Object_344"],
  tyreFL: ["Object_8", "Object_11", "Object_89", "Object_91", "Object_93"],
  tyreFR: ["Object_63", "Object_65", "Object_67", "Object_393"],
  tyreRL: ["Object_119"],
  tyreRR: ["Object_139", "Object_141", "Object_143", "Object_354", "Object_401"],
  brakeFL: ["Object_13", "Object_16", "Object_19"],
  brakeFR: ["Object_404", "Object_396", "Object_398"],
  brakeRL: ["Object_122", "Object_124", "Object_174", "Object_176", "Object_178"],
  brakeRR: ["Object_357", "Object_359"],
};

// Monocoque meshes that also carry the nose cone; split at the front bulkhead (normalised forward position).
// The cut sits ahead of the front suspension pick-ups and brake ducts so nothing is left hanging off the chassis.
const NOSE_SPLIT = { meshes: ["Object_40", "Object_129", "Object_103"], cut: 0.65 };
// Front wing pieces per side and the damage % at which each breaks off (UDP only reports left/right %, so the game's
// visual stages are mirrored: a chip off the flap tips, the endplate, the outer half of the flaps, all flaps, finally
// the whole side). In game ~12% only chips the flap tips next to the endplate.
// `lat` bands are |lateral| normalised to the car half-width, in ascending order; the central section stays on the nose.
const WING_SPLIT = {
  Object_351: [{ part: "endplate", lat: 0, min: 25 }],
  Object_165: [
    { part: "center", lat: 0 },
    { part: "flapInner", lat: 0.18, min: 70 },
    { part: "flapOuter", lat: 0.46, min: 45 },
    { part: "flapTip", lat: 0.62, min: 10 },
  ],
  Object_127: [
    { part: "center", lat: 0 },
    { part: "main", lat: 0.18, min: 95 },
  ],
};
const DEBRIS_MS = 1400;

// Car-local coordinates: f = forward (+1 nose, −1 rear), r = right, u = up; all normalised to the half-extents.
// `view` is the direction the camera looks from when zoomed on that region.
const REGIONS = {
  frontWingL: { group: "frontWing", side: -1, at: [0.92, -0.55, -0.55], view: [0.75, -0.7, 0.45], label: "Front wing · left" },
  frontWingR: { group: "frontWing", side: 1, at: [0.92, 0.55, -0.55], view: [0.75, 0.7, 0.45], label: "Front wing · right" },
  rearWing: { group: "rearWing", at: [-0.9, 0, 0.55], view: [-0.8, 0.45, 0.55], label: "Rear wing" },
  tyreFL: { group: "tyreFL", view: [0.3, -1, 0.3], label: "Front-left tyre" },
  tyreFR: { group: "tyreFR", view: [0.3, 1, 0.3], label: "Front-right tyre" },
  tyreRL: { group: "tyreRL", view: [-0.3, -1, 0.3], label: "Rear-left tyre" },
  tyreRR: { group: "tyreRR", view: [-0.3, 1, 0.3], label: "Rear-right tyre" },
};

// Base camera direction (car-local): right-hand profile, nose pointing screen-right, slightly raised.
const BASE_VIEW = [0.1, 1, 0.22];
const BASE_FILL = 0.78;
const ZOOM = 0.46;
const T_IN = 900;
const T_HOLD = 1700;
const T_OUT = 900;
// Pit stop timeline (ms from the car stopping). The old wheels slide out and are carried away backwards at full
// extension; the new set arrives from the front at the same spot and slides on. Then the camera returns.
const PIT = {
  camIn: 700, jackUp: [150, 450],
  off: 500, offDur: 450, swap: 1080, awayDur: 420,
  arrive: 1180, arriveDur: 260, on: 1440, onDur: 480,
  jackDown: [2050, 2300], camBack: 2350, camBackDur: 700,
};
const PIT_CARRY_M = 0.55;
const MASK_MAX = 1024;
// A nose change keeps the car on the jacks for ~8 s: slow slide off, carried away, new nose aligned and pushed home.
const PIT_NOSE = {
  off: 600, offDur: 1300, swap: 2100, awayDur: 900,
  arrive: 2500, arriveDur: 1100, on: 3900, onDur: 1900,
  jackDown: [6300, 6600], camBack: 6800, camBackDur: 800,
};
const PIT_NOSE_OUT_M = 0.5;
// Front three-quarter view for a nose change, so the nose moving forward stays inside the visible stage.
const PIT_NOSE_VIEW = [0.95, 0.85, 0.5];
const PIT_NOSE_ZOOM = 1.0;
const PIT_NOSE_TARGET = 0.3;
const PIT_STAGGER = { FL: 0, FR: 60, RL: 110, RR: 40 };
const PIT_VIEW = [0.3, 1, 0.62];
const PIT_ZOOM = 0.92;
const PIT_WHEEL_OUT_M = 0.62;
const PIT_LIFT_M = 0.06;
// Emissive strengths are kept low so the tint reads as a translucent wash over the livery.
const TYRE_TINT = 0.009;
const DAMAGE_TINT = 0.15;
const GLOW_EXTRA = 0.3;
// Real F1 18" overall radius (~720 mm). Angular rate is independent of model scale.
const WHEEL_RADIUS_M = 0.36;
// True wheel RPM strobes on a 60 fps side view; keep it readable but clearly speed-linked.
const SPIN_SCALE = 0.32;
// Track backdrop: a looping straight scaled so the car model matches a real ~5.6 m F1 car.
const CAR_LENGTH_M = 5.6;
const TRACK_TILES = 8;
const GRASS_TILE_M = 6;
const BG_HEX = 0x12151d;

const WEAR_STOPS = [[0, 0x18d35a], [30, 0xffd23f], [65, 0xff1e2d]];
// Damage cards: green means healthy.
const DAMAGE_STOPS = [[0, 0x18d35a], [40, 0xffd23f], [80, 0xff1e2d]];
// On the car only damaged parts are tinted, so the scale starts at yellow.
const DAMAGE_TINT_STOPS = [[0, 0xffd23f], [45, 0xff8a00], [80, 0xff1e2d]];
// Pirelli sidewall / logo colours (UDP visual compound ids).
export const COMPOUND_HEX = {
  16: 0xe10600,
  17: 0xffd200,
  18: 0xf4f5f7,
  7: 0x2db84c,
  8: 0x0090d4,
};

function gradient(stops, value) {
  const v = Number(value) || 0;
  if (v <= stops[0][0]) return new THREE.Color(stops[0][1]);
  for (let i = 1; i < stops.length; i += 1) {
    const [p1, c1] = stops[i];
    if (v <= p1) {
      const [p0, c0] = stops[i - 1];
      return new THREE.Color(c0).lerp(new THREE.Color(c1), (v - p0) / (p1 - p0));
    }
  }
  return new THREE.Color(stops[stops.length - 1][1]);
}

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const WEAR_GRADIENT = WEAR_STOPS;
export const DAMAGE_GRADIENT = DAMAGE_STOPS;
export const DAMAGE_TINT_GRADIENT = DAMAGE_TINT_STOPS;
export function gradientCss(stops, value) {
  return `#${gradient(stops, value).getHexString()}`;
}

export class RaceCar3D {
  constructor(canvas, { clearColor = 0x12151d } = {}) {
    this.canvas = canvas;
    this.onFocus = null;
    this._loaded = false;
    this._groups = {};
    this._steady = new Map();
    this._prevDamage = null;
    this._queue = [];
    this._anim = null;
    this._regionCache = new Map();
    this._wheels = [];
    this._stripeMats = [];
    this._stripeBaseMap = null;
    this._stripeCache = new Map();
    this._compoundId = null;
    this._rubber = [];
    this._tyreWear = { FL: 0, FR: 0, RL: 0, RR: 0 };
    this._tyreMaps = null;
    this._speedKmh = 0;
    this._speedShown = 0;
    this._lastTick = 0;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setClearColor(clearColor, 0);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(4, 10, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x8899ff, 0.45);
    fill.position.set(-6, 2, -4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xff4422, 0.25);
    rim.position.set(0, -4, -8);
    scene.add(rim);
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.01, 500);
    this._target = new THREE.Vector3();

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(canvas.parentElement || canvas);
    this._resize();
    const loop = (now) => {
      this._raf = requestAnimationFrame(loop);
      this._tick(now);
      renderer.render(scene, this.camera);
    };
    this._raf = requestAnimationFrame(loop);
  }

  load(url) {
    return new Promise((resolve, reject) => {
      new GLTFLoader().load(
        url,
        (gltf) => {
          const root = gltf.scene;
          this.scene.add(root);
          const byName = new Map();
          const all = [];
          root.traverse((o) => {
            if (!o.isMesh) return;
            o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
            o.userData.baseEmissive = this._materials(o).map((m) => ({
              color: m.emissive ? m.emissive.clone() : null,
              intensity: m.emissiveIntensity ?? 1,
            }));
            byName.set(o.name, o);
            all.push(o);
          });
          const used = new Set();
          for (const [group, names] of Object.entries(MESH_EXACT)) {
            this._groups[group] = names.map((n) => byName.get(n)).filter(Boolean);
            this._groups[group].forEach((m) => used.add(m));
          }
          this._groups.body = all.filter((m) => !used.has(m));
          this._root = root;
          this._frame(root);
          this._splitWing(byName);
          this._setupNose(this._splitNose(byName));
          this._setupWheels();
          this._discoverStripe();
          this._discoverRubber();
          this._loaded = true;
          resolve();
        },
        undefined,
        reject,
      );
    });
  }

  _materials(mesh) {
    return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  }

  /** Material.clone() deep-copies userData through JSON, which would serialise the tyre textures kept there. */
  _cloneMat(m) {
    const ud = m.userData;
    m.userData = {};
    const c = m.clone();
    m.userData = ud;
    c.userData = { ...ud };
    return c;
  }

  /**
   * The nose cone is baked into the monocoque meshes. Clip them at the front bulkhead plane (triangles crossing it are
   * cut, with interpolated vertices) so the nose becomes its own mesh with a straight joint.
   */
  _splitNose(byName) {
    const out = [];
    const p = new THREE.Vector3();
    for (const name of NOSE_SPLIT.meshes) {
      const src = byName.get(name);
      const geo = src?.geometry;
      if (!geo?.index || Array.isArray(src.material)) continue;
      src.updateWorldMatrix(true, false);
      const pos = geo.attributes.position;
      const along = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(src.matrixWorld).sub(this._center);
        along[i] = p.dot(this._axes.f) / this._half.f - NOSE_SPLIT.cut;
      }
      const [keepGeo, noseGeo] = this._clipGeometry(geo, along);
      if (!noseGeo) continue;
      src.geometry = keepGeo;
      geo.dispose();
      out.push(this._siblingMesh(src, noseGeo, `${name}_nose`));
    }
    return out;
  }

  /**
   * Split `geo` where the per-vertex field `value` crosses 0; triangles crossing it are cut with interpolated vertices.
   * Returns [below, above] geometries (null when a side is empty).
   */
  _clipGeometry(geo, value) {
    // Each side collects vertices as (a, b, t) = lerp(vertex a, vertex b, t); shared cut edges map to one vertex.
    const side = () => ({ keys: new Map(), verts: [], idx: [] });
    const lo = side();
    const hi = side();
    const vert = (s, a, b = a) => {
      if (a > b) [a, b] = [b, a];
      const key = a === b ? a : `${a}_${b}`;
      let i = s.keys.get(key);
      if (i === undefined) {
        i = s.verts.length;
        s.keys.set(key, i);
        s.verts.push(a === b ? [a, a, 0] : [a, b, value[a] / (value[a] - value[b])]);
      }
      return i;
    };
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const tri = [idx[i], idx[i + 1], idx[i + 2]];
      const up = tri.map((v) => value[v] > 0);
      const n = up.filter(Boolean).length;
      if (n === 0 || n === 3) {
        const s = n ? hi : lo;
        for (const v of tri) s.idx.push(vert(s, v));
        continue;
      }
      // Rotate so the lone vertex (the one on its own side) comes first; rotation keeps the winding.
      const lone = up.findIndex((f) => f === (n === 1));
      const [a, b, c] = [tri[lone], tri[(lone + 1) % 3], tri[(lone + 2) % 3]];
      const loneSide = n === 1 ? hi : lo;
      const pairSide = n === 1 ? lo : hi;
      loneSide.idx.push(vert(loneSide, a), vert(loneSide, a, b), vert(loneSide, a, c));
      const ab = vert(pairSide, a, b);
      const ac = vert(pairSide, a, c);
      pairSide.idx.push(ab, vert(pairSide, b), vert(pairSide, c), ab, vert(pairSide, c), ac);
    }
    return [lo, hi].map((s) => (s.idx.length ? this._buildGeometry(geo, s) : null));
  }

  /** New geometry from `s.verts` entries (a, b, t) = lerp(vertex a, vertex b, t) of `geo`, indexed by `s.idx`. */
  _buildGeometry(geo, s) {
    const g = new THREE.BufferGeometry();
    for (const [key, attr] of Object.entries(geo.attributes)) {
      const n = attr.itemSize;
      const arr = new attr.array.constructor(s.verts.length * n);
      const read = attr.isInterleavedBufferAttribute
        ? (i, k) => attr.data.array[i * attr.data.stride + attr.offset + k]
        : (i, k) => attr.array[i * n + k];
      const integer = !(arr instanceof Float32Array || arr instanceof Float64Array);
      s.verts.forEach(([a, b, t], j) => {
        for (let k = 0; k < n; k++) {
          const v = read(a, k) * (1 - t) + read(b, k) * t;
          arr[j * n + k] = integer ? Math.round(v) : v;
        }
      });
      g.setAttribute(key, new THREE.BufferAttribute(arr, n, attr.normalized));
    }
    g.setIndex(s.idx);
    return g;
  }

  /** Mesh with `src`'s transform and its own copy of `src`'s material, added next to `src`. */
  _siblingMesh(src, geometry, name) {
    const mesh = new THREE.Mesh(geometry, src.material.clone());
    mesh.name = name;
    mesh.castShadow = src.castShadow;
    mesh.receiveShadow = src.receiveShadow;
    mesh.renderOrder = src.renderOrder;
    mesh.position.copy(src.position);
    mesh.quaternion.copy(src.quaternion);
    mesh.scale.copy(src.scale);
    mesh.userData.baseEmissive = src.userData.baseEmissive.map((e) => ({ color: e.color?.clone() ?? null, intensity: e.intensity }));
    src.parent.add(mesh);
    return mesh;
  }

  /**
   * Cut the front wing meshes into per-side pieces along lateral planes so damage stages can remove them. Each piece
   * gets its own material, which keeps the left/right tint independent.
   */
  _splitWing(byName) {
    this._wingParts = [];
    const p = new THREE.Vector3();
    const pieces = [];
    for (const [name, bands] of Object.entries(WING_SPLIT)) {
      const src = byName.get(name);
      const geo = src?.geometry;
      if (!geo?.index || Array.isArray(src.material)) continue;
      src.updateWorldMatrix(true, false);
      const lateral = (g) => {
        const pos = g.attributes.position;
        const out = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(src.matrixWorld).sub(this._center);
          out[i] = p.dot(this._axes.r) / this._half.r;
        }
        return out;
      };
      const cuts = bands.flatMap((b) => (b.lat > 0 ? [-b.lat, b.lat] : b.part === "center" ? [] : [0]));
      let geos = [geo];
      for (const cut of cuts.sort((a, b) => a - b)) {
        geos = geos.flatMap((g) => {
          const parts = this._clipGeometry(g, lateral(g).map((l) => l - cut)).filter(Boolean);
          if (parts.length < 2) {
            parts.forEach((x) => x.dispose());
            return [g];
          }
          if (g !== geo) g.dispose();
          return parts;
        });
      }
      for (const g of geos) {
        const lat = lateral(g);
        const mid = (Math.min(...lat) + Math.max(...lat)) / 2;
        const band = bands.reduce((hit, b) => (Math.abs(mid) >= b.lat ? b : hit), bands[0]);
        const side = band.part === "center" ? 0 : Math.sign(mid) || 1;
        const mesh = this._siblingMesh(src, g === geo ? geo.clone() : g, `${name}_${band.part}_${side}`);
        pieces.push(mesh);
        if (band.min != null) this._wingParts.push({ mesh, side, min: band.min });
      }
      src.removeFromParent();
      geo.dispose();
      this._groups.frontWing = this._groups.frontWing.filter((m) => m !== src);
    }
    this._groups.frontWing.push(...pieces);
    this._wingStage = null;
    this._debris = [];
  }

  /** Nose cone + front wing move as one assembly during a nose change; only the wing takes part in damage tinting. */
  _setupNose(noseMeshes) {
    const pivot = new THREE.Group();
    pivot.name = "nosePivot";
    this.scene.add(pivot);
    for (const m of [...noseMeshes, ...(this._groups.frontWing || [])]) pivot.attach(m);
    this._nosePivot = pivot;
  }

  _hasMat(mesh, name) {
    return this._materials(mesh).some((m) => m.name === name);
  }

  _canvasTex(canvas, { data = false, repeatX = 1, repeatY = 1 } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  _heightToNormal(imageData, strength = 2.2) {
    const { width: w, height: h, data } = imageData;
    const out = new ImageData(w, h);
    const z = data;
    const lum = (i) => z[i];
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        const xL = ((x + w - 1) % w);
        const xR = ((x + 1) % w);
        const yD = ((y + h - 1) % h);
        const yU = ((y + 1) % h);
        const dx = (lum((y * w + xL) * 4) - lum((y * w + xR) * 4)) * strength / 255;
        const dy = (lum((yD * w + x) * 4) - lum((yU * w + x) * 4)) * strength / 255;
        const len = Math.hypot(dx, dy, 1) || 1;
        out.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
        out.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
        out.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        out.data[i + 3] = 255;
      }
    }
    return out;
  }

  _makeGrooveHeight(kind) {
    // TIRE_TREAD UVs live in V ≈ 0.53–0.92, U wraps the circumference.
    const w = 2048;
    const h = 1024;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    const yA = 0.534 * h;
    const yB = 0.918 * h;
    // Draw in millimetres (u around the circumference, x across the tread) so the pattern keeps real proportions.
    const C = 2070;
    const W = 300;
    const mid = W / 2;
    ctx.setTransform(w / C, 0, 0, (yB - yA) / W, 0, yA);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const pitches = kind === "wet" ? 36 : 28;
    const P = C / pitches;
    const eachPitch = (fn) => { for (let k = -3; k < pitches + 3; k += 1) fn(k * P, k); };
    const wavy = (x, amp, width, zig = false) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let u = -P, first = true; u <= C + P; u += zig ? P / 2 : 3, first = false) {
        const phase = u / P;
        const off = zig ? ((Math.round(phase * 2) % 2) ? amp : -amp) : Math.sin(phase * Math.PI * 2) * amp;
        if (first) ctx.moveTo(u, x + off);
        else ctx.lineTo(u, x + off);
      }
      ctx.stroke();
    };

    if (kind !== "wet") {
      // Intermediate: swept V grooves from the centre to each shoulder, staggered left/right, plus shoulder waves.
      ctx.strokeStyle = "#383838";
      eachPitch((u) => {
        for (const side of [-1, 1]) {
          const u0 = u + (side > 0 ? P * 0.5 : 0);
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(u0, mid + side * 10);
          ctx.bezierCurveTo(u0 - 14, mid + side * 55, u0 - 48, mid + side * 105, u0 - 105, mid + side * 152);
          ctx.stroke();
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(u0 - P * 0.5 - 6, mid + side * 38);
          ctx.bezierCurveTo(u0 - P * 0.5 - 14, mid + side * 62, u0 - P * 0.5 - 30, mid + side * 84, u0 - P * 0.5 - 50, mid + side * 104);
          ctx.stroke();
        }
      });
      wavy(62, 5, 4.5);
      wavy(W - 62, 5, 4.5);
      return { canvas, imageData: ctx.getImageData(0, 0, w, h) };
    }

    // Full wet: directional block pattern — zig-zag circumferential grooves, swept laterals, sipes in every block.
    ctx.strokeStyle = "#242424";
    const rows = [0, 48, 99, 150, 201, 252, 300];
    for (const x of rows.slice(1, -1)) wavy(x, 3, x === mid ? 7 : 6, true);
    eachPitch((u) => {
      for (let r = 0; r < rows.length - 1; r += 1) {
        const a = rows[r] + 3;
        const b = rows[r + 1] - 3;
        const shoulder = r === 0 || r === rows.length - 2;
        const stagger = (r % 2) * P * 0.45;
        const along = (x) => { const d = Math.abs(x - mid); return u + stagger + d * 0.22 + (d / mid) ** 2 * 30; };
        ctx.lineWidth = shoulder ? 7 : 5.5;
        ctx.beginPath();
        ctx.moveTo(along(a), a);
        ctx.lineTo(along(b), b);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(along(a + 6) + P * 0.5, a + 6);
        ctx.lineTo(along(b - 6) + P * 0.5, b - 6);
        ctx.stroke();
      }
    });
    return { canvas, imageData: ctx.getImageData(0, 0, w, h) };
  }

  _makeGrainHeight() {
    const w = 256;
    const h = 256;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const n = (Math.sin(x * 0.37 + y * 0.21) + Math.sin(x * 0.11 - y * 0.47) + Math.sin((x + y) * 0.09)) / 3;
        const speckle = Math.random();
        const grain = speckle > 0.82 ? speckle : 0.45 + n * 0.2;
        const v = Math.max(0, Math.min(255, grain * 255));
        const i = (y * w + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas, imageData: img };
  }

  _composeAlbedo(baseMap, overlayCanvas) {
    const img = baseMap?.image;
    if (!img || !overlayCanvas) return baseMap;
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(overlayCanvas, 0, 0, img.width, img.height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = baseMap.colorSpace;
    tex.flipY = baseMap.flipY;
    tex.wrapS = baseMap.wrapS;
    tex.wrapT = baseMap.wrapT;
    tex.needsUpdate = true;
    return tex;
  }

  _ensureTyreMaps() {
    if (this._tyreMaps) return this._tyreMaps;
    const pack = (height, strength, repeatX, repeatY) => {
      const normalCanvas = document.createElement("canvas");
      normalCanvas.width = height.canvas.width;
      normalCanvas.height = height.canvas.height;
      const nctx = normalCanvas.getContext("2d");
      nctx.putImageData(this._heightToNormal(height.imageData, strength), 0, 0);
      return {
        height: this._canvasTex(height.canvas, { data: true, repeatX, repeatY }),
        normal: this._canvasTex(normalCanvas, { data: true, repeatX, repeatY }),
      };
    };
    const inter = this._makeGrooveHeight("inter");
    const wet = this._makeGrooveHeight("wet");
    const grain = this._makeGrainHeight();
    this._tyreMaps = {
      inter: pack(inter, 4.6, 1, 1),
      wet: pack(wet, 5.8, 1, 1),
      grain: pack(grain, 3.2, 8, 3),
      interAlbedo: inter.canvas,
      wetAlbedo: wet.canvas,
    };
    return this._tyreMaps;
  }

  _discoverRubber() {
    this._rubber = [];
    const pivots = this._wheels.map((p) => ({
      corner: p.name.replace("wheelPivot_", ""),
      pos: p.position,
    }));
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const mat of this._materials(o)) {
        const kind = mat.name === "TIRE_TREAD" ? "tread" : mat.name === "TIRE_SIDES" ? "side" : null;
        if (!kind) continue;
        let corner = ["FL", "FR", "RL", "RR"].find((c) => (this._groups[`tyre${c}`] || []).includes(o));
        if (!corner && pivots.length) {
          const at = this._meshCenter(o);
          let best = pivots[0];
          let bestD = at.distanceTo(best.pos);
          for (const p of pivots) {
            const d = at.distanceTo(p.pos);
            if (d < bestD) {
              bestD = d;
              best = p;
            }
          }
          corner = best.corner;
        }
        if (!mat.userData.tyreBase) {
          mat.userData.tyreBase = {
            roughness: mat.roughness,
            metalness: mat.metalness,
            color: mat.color.clone(),
            map: mat.map,
            composed: new Map(),
          };
        }
        this._rubber.push({ mesh: o, mat, kind, corner: corner || "FR" });
      }
    });
  }

  _applyTyreSurface() {
    const maps = this._ensureTyreMaps();
    const grooved = this._compoundId === 7 || this._compoundId === 8;
    const groove = this._compoundId === 8 ? maps.wet : maps.inter;
    for (const item of this._rubber) {
      const wear = Math.max(0, Math.min(1, (Number(this._tyreWear[item.corner]) || 0) / 70));
      const mat = item.mat;
      mat.metalness = 0.035;
      mat.roughness = THREE.MathUtils.lerp(0.32, 0.95, wear);
      if ("clearcoat" in mat) {
        mat.clearcoat = THREE.MathUtils.lerp(0.48, 0, Math.min(1, wear * 1.25));
        mat.clearcoatRoughness = THREE.MathUtils.lerp(0.1, 0.65, wear);
      }
      if (item.kind === "tread") {
        const baseMap = mat.userData.tyreBase.map;
        mat.color.setScalar(THREE.MathUtils.lerp(1, 0.78, wear));
        if (grooved) {
          const key = this._compoundId === 8 ? "wet" : "inter";
          if (!maps.composed) maps.composed = {};
          if (!maps.composed[key] && baseMap) maps.composed[key] = this._composeAlbedo(baseMap, maps[`${key}Albedo`]);
          mat.map = maps.composed[key] || baseMap;
          mat.normalMap = groove.normal;
          mat.normalScale.set(2.4, 2.4);
          mat.roughnessMap = groove.height;
          mat.bumpMap = wear > 0.12 ? maps.grain.height : null;
          mat.bumpScale = wear > 0.12 ? 0.02 * wear : 0;
        } else {
          mat.map = baseMap;
          const grainOn = wear > 0.14;
          mat.normalMap = grainOn ? maps.grain.normal : null;
          mat.normalScale.set(0.85 * wear, 0.85 * wear);
          mat.roughnessMap = grainOn ? maps.grain.height : null;
          mat.bumpMap = grainOn ? maps.grain.height : null;
          mat.bumpScale = grainOn ? 0.028 * Math.max(0, wear - 0.1) : 0;
        }
      } else {
        mat.color.copy(mat.userData.tyreBase.color);
        mat.normalMap = null;
        mat.roughnessMap = null;
        const grainOn = wear > 0.22;
        mat.bumpMap = grainOn ? maps.grain.height : null;
        mat.bumpScale = grainOn ? 0.01 * wear : 0;
      }
      // Wear tint is masked so the compound stripe, lettering and inter/wet grooves stay readable.
      mat.emissiveMap = item.kind === "side" ? this._sideTintMask() : this._treadTintMask(mat.map);
      // Only a change in which texture slots are used needs a shader rebuild; swaps and scalars do not.
      const slots = [mat.map, mat.normalMap, mat.roughnessMap, mat.bumpMap, mat.emissiveMap].map((t) => (t ? 1 : 0)).join("");
      if (mat.userData.slots !== slots) {
        mat.userData.slots = slots;
        mat.needsUpdate = true;
      }
    }
  }

  /** Builds every compound / groove / mask texture up front so switching compounds mid-session doesn't stall a frame. */
  async warmUp() {
    if (!this._loaded) return;
    // One heavy step per idle slot, so warming never blocks input for long.
    const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 16)));
    const upload = (tex) => tex && this.renderer.initTexture(tex);
    await idle();
    const maps = this._ensureTyreMaps();
    for (const t of [maps.inter.normal, maps.inter.height, maps.wet.normal, maps.wet.height, maps.grain.normal, maps.grain.height]) {
      await idle();
      upload(t);
    }
    for (const key of Object.keys(COMPOUND_HEX).map(Number)) {
      await idle();
      if (!this._stripeCache.has(key) && this._stripeBaseMap) {
        const map = key === 17 ? this._stripeBaseMap : this._remapStripe(this._stripeBaseMap, COMPOUND_HEX[key]);
        if (map) this._stripeCache.set(key, map);
      }
      upload(this._stripeCache.get(key));
    }
    await idle();
    upload(this._sideTintMask());
    const treadBase = this._rubber.find((it) => it.kind === "tread")?.mat.userData.tyreBase?.map;
    if (treadBase) {
      if (!maps.composed) maps.composed = {};
      for (const key of ["inter", "wet"]) {
        await idle();
        if (!maps.composed[key]) maps.composed[key] = this._composeAlbedo(treadBase, maps[`${key}Albedo`]);
        upload(maps.composed[key]);
        await idle();
        upload(this._treadTintMask(maps.composed[key]));
      }
      await idle();
      upload(this._treadTintMask(treadBase));
    }
    await idle();
    await this._warmPitShaders();
  }

  /**
   * A pit stop fades wheels and nose (transparent shader variants) and fits fresh tyres (no grain maps), each a shader
   * the car hasn't used yet. Compile those on hidden clones up front; the renderer shares programs by key, so the
   * real materials pick them up without a stall.
   */
  async _warmPitShaders() {
    const meshes = [];
    for (const pivot of [...this._wheels, this._nosePivot].filter(Boolean)) {
      pivot.traverse((o) => {
        if (o.isMesh) meshes.push(o);
      });
    }
    if (!meshes.length) return;
    const snapshot = () => meshes.map((o) => this._materials(o).map((m) => this._cloneMat(m)));
    const current = snapshot();
    const wear = { ...this._tyreWear };
    for (const c of ["FL", "FR", "RL", "RR"]) this._tyreWear[c] = 0;
    this._applyTyreSurface();
    const fresh = snapshot();
    Object.assign(this._tyreWear, wear);
    this._applyTyreSurface();

    const helper = new THREE.Scene();
    for (const [variant, transparent] of [[current, true], [fresh, true], [fresh, false]]) {
      variant.forEach((mats, i) => {
        for (const m of mats) m.transparent = transparent;
        helper.add(new THREE.Mesh(meshes[i].geometry, mats.length > 1 ? mats : mats[0]));
      });
    }
    helper.updateMatrixWorld(true);
    if (this.renderer.compileAsync) await this.renderer.compileAsync(helper, this.camera, this.scene);
    else this.renderer.compile(helper, this.camera, this.scene);
    this._pitWarm = helper;
  }

  _maskFrom(src, fn) {
    const img = src?.image;
    if (!img || !img.width) return null;
    // Tint masks only scale the emissive glow, so half resolution is plenty and keeps each pass short.
    const scale = Math.min(1, MASK_MAX / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    fn(data.data);
    ctx.putImageData(data, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.flipY = src.flipY;
    tex.wrapS = src.wrapS;
    tex.wrapT = src.wrapT;
    tex.needsUpdate = true;
    return tex;
  }

  /** White on bare sidewall rubber, black on the compound stripe and lettering. */
  _sideTintMask() {
    if (this._sideMask !== undefined) return this._sideMask;
    this._sideMask = this._maskFrom(this._stripeBaseMap, (d) => {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const painted = (Math.min(r, g) - b > 22 && r + g > 70) || r + g + b > 180;
        const v = painted ? 0 : 255;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    });
    return this._sideMask;
  }

  /** Tread brightness normalised to 0–1, so grooves take less tint than the rubber around them. */
  _treadTintMask(map) {
    if (!map) return null;
    if (!this._treadMasks) this._treadMasks = new WeakMap();
    if (this._treadMasks.has(map)) return this._treadMasks.get(map);
    const mask = this._maskFrom(map, (d) => {
      const hist = new Uint32Array(256);
      for (let i = 0; i < d.length; i += 4) hist[(d[i] + d[i + 1] + d[i + 2]) / 3 | 0] += 1;
      let seen = 0, top = 255;
      const want = (d.length / 4) * 0.95;
      for (let v = 0; v < 256; v += 1) { seen += hist[v]; if (seen >= want) { top = Math.max(1, v); break; } }
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        const v = Math.min(255, (l / top) ** 1.6 * 255);
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    });
    this._treadMasks.set(map, mask);
    return mask;
  }

  _discoverStripe() {
    this._stripeMats = [];
    this._stripeBaseMap = null;
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const mat of this._materials(o)) {
        if (mat.name !== "TIRE_SIDES") continue;
        this._stripeMats.push(mat);
        if (mat.map && !this._stripeBaseMap) this._stripeBaseMap = mat.map;
      }
    });
  }

  _remapStripe(baseMap, hex) {
    const img = baseMap?.image;
    if (!img || !img.width) return null;
    const w = img.width;
    const h = img.height;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, w, h);
    const d = imageData.data;
    const tr = (hex >> 16) & 255;
    const tg = (hex >> 8) & 255;
    const tb = hex & 255;
    const tmax = Math.max(tr, tg, tb, 1);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (Math.min(r, g) - b <= 22 || r + g <= 70) continue;
      const t = Math.max(r, g, 1) / 255;
      d[i] = Math.min(255, (tr * t * 255) / tmax);
      d[i + 1] = Math.min(255, (tg * t * 255) / tmax);
      d[i + 2] = Math.min(255, (tb * t * 255) / tmax);
    }
    ctx.putImageData(imageData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = baseMap.colorSpace;
    tex.flipY = baseMap.flipY;
    tex.wrapS = baseMap.wrapS;
    tex.wrapT = baseMap.wrapT;
    tex.magFilter = baseMap.magFilter;
    tex.minFilter = baseMap.minFilter;
    tex.needsUpdate = true;
    return tex;
  }

  _applyCompound(id) {
    const key = COMPOUND_HEX[id] != null ? Number(id) : 17;
    if (key === this._compoundId || !this._stripeMats.length || !this._stripeBaseMap) return;
    this._compoundId = key;
    let map = this._stripeCache.get(key);
    if (!map) {
      map = key === 17 ? this._stripeBaseMap : this._remapStripe(this._stripeBaseMap, COMPOUND_HEX[key]);
      if (!map) return;
      this._stripeCache.set(key, map);
    }
    for (const mat of this._stripeMats) {
      mat.map = map;
      mat.needsUpdate = true;
    }
    this._applyTyreSurface();
  }

  _frame(root) {
    const box = new THREE.Box3().setFromObject(root);
    this._center = box.getCenter(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0);
    const centerOf = (meshes) => {
      const b = new THREE.Box3();
      meshes.forEach((m) => b.expandByObject(m));
      return b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
    };
    const front = centerOf(this._groups.frontWing);
    const rear = centerOf(this._groups.rearWing);
    let forward = front && rear ? front.clone().sub(rear) : new THREE.Vector3(0, 0, 1);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward = new THREE.Vector3(0, 0, 1);
    forward.normalize();
    const right = forward.clone().cross(up).normalize();
    this._axes = { f: forward, r: right, u: up };
    const size = box.getSize(new THREE.Vector3());
    this._groundY = box.min.y;
    const alongF = Math.abs(size.x * forward.x) + Math.abs(size.z * forward.z);
    const alongR = Math.abs(size.x * right.x) + Math.abs(size.z * right.z);
    this._half = { f: alongF / 2, r: alongR / 2, u: size.y / 2 };
    this.camera.near = alongF / 400;
    this.camera.far = alongF * 60;
    this._applyProjection();
    this._basePose = this._computeBasePose();
    this.camera.position.copy(this._basePose.pos);
    this._target.copy(this._basePose.target);
    this.camera.lookAt(this._target);
  }

  loadTrack(url) {
    return new Promise((resolve, reject) => {
      new GLTFLoader().load(url, (gltf) => {
        if (this._loaded) this._setupTrack(gltf.scene);
        resolve();
      }, undefined, reject);
    });
  }

  _setupTrack(tile) {
    const s = (this._half.f * 2) / CAR_LENGTH_M;
    tile.updateMatrixWorld(true);
    const tb = new THREE.Box3().setFromObject(tile, true);
    const tileLen = tb.max.x - tb.min.x;
    let grassMat = null;
    tile.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of this._materials(o)) {
        if (!grassMat && /grass/i.test(m.name) && m.map) grassMat = m;
        if (m.metalness !== undefined && m.metalness > 0.3) m.metalness = 0.3;
      }
    });

    const holder = new THREE.Group();
    holder.name = "trackBackdrop";
    holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this._axes.f, this._axes.u, this._axes.r));
    holder.scale.setScalar(s);
    holder.position.set(this._center.x, this._groundY, this._center.z);

    const tiles = [];
    for (let i = 0; i < TRACK_TILES; i += 1) {
      const t = i === 0 ? tile : tile.clone();
      holder.add(t);
      tiles.push(t);
    }

    const span = 800;
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 1, metalness: 0 });
    if (grassMat) {
      const map = grassMat.map.clone();
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(span / GRASS_TILE_M, span / GRASS_TILE_M);
      map.needsUpdate = true;
      groundMat.map = map;
      groundMat.color.copy(grassMat.color);
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span, span), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.25;
    holder.add(ground);

    this.scene.add(holder);
    this._track = { holder, tiles, tileLen, ground, shift: 0, s };
    this._layoutTiles();
    this._addContactShadow();
    this._updateFog();
  }

  _layoutTiles() {
    const t = this._track;
    const n = t.tiles.length;
    const period = t.tileLen * 2;
    const start = -Math.floor(n / 2) * t.tileLen;
    const wrap = ((t.shift % period) + period) % period;
    // Every other tile is mirrored so each join meets its own reflection: geometry and textures line up exactly.
    t.tiles.forEach((tile, i) => {
      tile.position.x = start + i * t.tileLen + wrap - t.tileLen / 2;
      tile.scale.x = i % 2 ? -1 : 1;
    });
    const map = t.ground.material.map;
    if (map) map.offset.x = -((t.shift / GRASS_TILE_M) % 1);
  }

  _scrollTrack(dt) {
    if (!this._track || dt <= 0) return;
    const metres = (this._speedShown / 3.6) * SPIN_SCALE * dt;
    if (metres <= 0) return;
    this._track.shift -= metres;
    if (Math.abs(this._track.shift) > 1e6) this._track.shift %= this._track.tileLen * GRASS_TILE_M;
    this._layoutTiles();
  }

  _addContactShadow() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d");
    g.translate(128, 64);
    g.scale(1, 0.5);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 124);
    grad.addColorStop(0, "rgba(0,0,0,0.78)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.45)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(-128, -128, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(this._half.f * 2.3, this._half.r * 2.9), mat);
    plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this._axes.f, this._axes.r.clone().negate(), this._axes.u));
    plane.position.set(this._center.x, this._groundY + 0.004 * this._half.f, this._center.z);
    plane.renderOrder = 1;
    this.scene.add(plane);
  }

  _updateFog() {
    if (!this._track || !this._basePose) return;
    const s = this._track.s;
    const near = this._basePose.dist + 6 * s;
    this.scene.fog = new THREE.Fog(BG_HEX, near, near + 60 * s);
  }

  _meshCenter(mesh) {
    mesh.updateWorldMatrix(true, false);
    return new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
  }

  _setupWheels() {
    this._wheels = [];
    const used = new Set();
    const cluster = (meshes, radius) => {
      const pts = meshes.map((m) => this._meshCenter(m));
      let best = [];
      for (const p of pts) {
        const near = meshes.filter((_, i) => pts[i].distanceTo(p) < radius);
        if (near.length > best.length) best = near;
      }
      return best.length ? best : meshes;
    };

    for (const corner of ["FL", "FR", "RL", "RR"]) {
      const raw = (this._groups[`tyre${corner}`] || []).filter((m) => m && !used.has(m));
      if (!raw.length) continue;
      const tyreMeshes = cluster(raw, 0.4);
      const box = new THREE.Box3();
      tyreMeshes.forEach((m) => box.expandByObject(m));
      if (box.isEmpty()) continue;
      const center = box.getCenter(new THREE.Vector3());
      const rims = (this._groups.body || []).filter((m) => {
        if (used.has(m)) return false;
        return this._meshCenter(m).distanceTo(center) < 0.18;
      });
      const meshes = [...tyreMeshes, ...rims];
      const pivot = new THREE.Group();
      pivot.name = `wheelPivot_${corner}`;
      this.scene.add(pivot);
      pivot.position.copy(center);
      pivot.userData.base = center.clone();
      pivot.userData.side = Math.sign(center.clone().sub(this._center).dot(this._axes.r)) || 1;
      for (const mesh of meshes) {
        pivot.attach(mesh);
        used.add(mesh);
      }
      this._wheels.push(pivot);
    }
  }

  _spinWheels(dt) {
    if (!this._wheels.length) return;
    this._speedShown += (this._speedKmh - this._speedShown) * Math.min(1, dt * 8);
    const omega = (this._speedShown / 3.6) / WHEEL_RADIUS_M * SPIN_SCALE;
    if (omega < 1e-4) return;
    const step = -omega * dt;
    const axis = this._axes.r;
    for (const pivot of this._wheels) pivot.rotateOnWorldAxis(axis, step);
  }

  _local([f, r, u]) {
    const { f: F, r: R, u: U } = this._axes;
    return this._center.clone()
      .addScaledVector(F, f * this._half.f)
      .addScaledVector(R, r * this._half.r)
      .addScaledVector(U, u * this._half.u);
  }

  _dir([f, r, u]) {
    const { f: F, r: R, u: U } = this._axes;
    return new THREE.Vector3().addScaledVector(F, f).addScaledVector(R, r).addScaledVector(U, u).normalize();
  }

  _computeBasePose() {
    const { w, h, viewW } = this._stageSize();
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const aspectForDist = viewW < w - 1 ? w / h : this.camera.aspect;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspectForDist);
    const len = this._half.f * 2;
    const carH = this._half.u * 2 + this._half.r * 0.6;
    const dist = Math.max(len / (2 * Math.tan(hfov / 2) * BASE_FILL), carH / (2 * Math.tan(vfov / 2) * 0.72));
    const target = this._center.clone();
    return { target, pos: target.clone().addScaledVector(this._dir(BASE_VIEW), dist), dist };
  }

  _stageSize() {
    const el = this.canvas.parentElement || this.canvas;
    const rect = el.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width) || el.clientWidth || 400);
    const h = Math.max(1, Math.round(rect.height) || el.clientHeight || 300);
    const rail = el.closest(".hero")?.querySelector(".hero-rail");
    let railW = 0;
    if (rail) {
      const er = el.getBoundingClientRect();
      const rr = rail.getBoundingClientRect();
      const overlapsVertically = rr.top < er.bottom && rr.bottom > er.top;
      const railOnRight = rr.left > er.left + er.width * 0.45;
      if (overlapsVertically && railOnRight && rr.left < er.right) {
        railW = Math.max(0, er.right - rr.left);
      }
    }
    return { w, h, viewW: Math.max(1, w - railW) };
  }

  _applyProjection() {
    const { w, h, viewW } = this._stageSize();
    this.camera.aspect = viewW / h;
    if (viewW >= w - 1) {
      this.camera.clearViewOffset();
    } else {
      this.camera.setViewOffset(w, h, 0, 0, viewW, h);
    }
    this.camera.updateProjectionMatrix();
  }

  _resize() {
    const { w, h } = this._stageSize();
    this.renderer.setSize(w, h, false);
    this._applyProjection();
    if (this._loaded) {
      this._basePose = this._computeBasePose();
      this._updateFog();
      if (!this._anim) {
        this.camera.position.copy(this._basePose.pos);
        this._target.copy(this._basePose.target);
        this.camera.lookAt(this._target);
      }
    }
  }

  _regionMeshes(region) {
    if (!this._regionCache.has(region)) this._regionCache.set(region, this._findRegionMeshes(region));
    return this._regionCache.get(region);
  }

  _findRegionMeshes(region) {
    const meshes = this._groups[region.group] || [];
    if (region.side) {
      const sideMeshes = meshes.filter((m) => {
        const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).sub(this._center);
        const lateral = c.dot(this._axes.r) / this._half.r;
        return lateral * region.side > -0.15;
      });
      return sideMeshes.length ? sideMeshes : meshes;
    }
    if (region.radius) {
      const p = this._local(region.at);
      const maxD = region.radius * this._half.f * 2;
      const near = meshes.filter((m) => new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).distanceTo(p) < maxD);
      return near;
    }
    return meshes;
  }

  _regionPoint(region, meshes) {
    if (region.at) return this._local(region.at);
    const b = new THREE.Box3();
    meshes.forEach((m) => b.expandByObject(m));
    return b.isEmpty() ? this._center.clone() : b.getCenter(new THREE.Vector3());
  }

  _setEmissive(mesh, color, intensity) {
    for (const m of this._materials(mesh)) {
      if (!m.emissive) continue;
      m.emissive.copy(color);
      m.emissiveIntensity = intensity * (m.userData.tintScale ?? 1);
    }
  }

  _restore(mesh) {
    this._materials(mesh).forEach((m, i) => {
      const base = mesh.userData.baseEmissive?.[i];
      if (!m.emissive || !base?.color) return;
      m.emissive.copy(base.color);
      m.emissiveIntensity = base.intensity;
    });
  }

  _clearSteady(meshes) {
    for (const mesh of meshes) {
      if (!this._steady.delete(mesh)) continue;
      if (!this._anim?.meshes.includes(mesh)) this._restore(mesh);
    }
  }

  _applySteady(meshes, color, intensity) {
    for (const mesh of meshes) {
      this._steady.set(mesh, { color, intensity });
      if (!this._anim?.meshes.includes(mesh)) this._setEmissive(mesh, color, intensity);
    }
  }

  _tintDamage(meshes, value) {
    const v = Number(value) || 0;
    if (v > 0) this._applySteady(meshes, gradient(DAMAGE_TINT_STOPS, v), DAMAGE_TINT);
    else this._clearSteady(meshes);
  }

  /**
   * @param {{ tyreWear?: Record<string, number>, damage?: Record<string, number>, speed?: number, compound?: number }} state
   *   tyreWear keyed FL FR RL RR; damage keyed by REGIONS names (0–100); speed in km/h.
   *   compound is the UDP visual id (16 soft, 17 medium, 18 hard, 7 inter, 8 wet).
   * Stripe follows the compound. Rubber gloss, grain and inter/wet grooves follow wear.
   */
  update({ tyreWear = {}, damage = {}, speed, compound } = {}) {
    if (!this._loaded) return;
    if (Number.isFinite(speed)) this._speedKmh = Math.max(0, speed);
    // During a pit stop the old set stays on the car until the wheels are off, then the new compound/wear is fitted.
    if (this._pit && !this._pit.swapped) this._pit.pending = { compound, tyreWear: { ...tyreWear } };
    else this._applyTyres(compound, tyreWear);
    const wingL = Number(damage.frontWingL) || 0;
    const wingR = Number(damage.frontWingR) || 0;
    // A damaged nose keeps its tint until the new one goes on.
    if (this._pit?.nose && !this._pit.noseSwapped) this._pit.pendingWing = [wingL, wingR];
    else this._tintFrontWing(wingL, wingR);
    this._tintDamage(this._groups.rearWing, damage.rearWing);

    if (this._prevDamage) {
      for (const [key, v] of Object.entries(damage)) {
        const prev = Number(this._prevDamage[key] || 0);
        if (REGIONS[key] && Number(v) - prev >= 1 && !this._queue.some((q) => q.key === key)) {
          this._queue.push({ key, value: Number(v) });
        }
      }
      if (this._queue.length > 4) this._queue.splice(0, this._queue.length - 4);
    }
    this._prevDamage = { ...damage };
  }

  _tintFrontWing(wingL, wingR) {
    const l = this._regionMeshes(REGIONS.frontWingL);
    const r = this._regionMeshes(REGIONS.frontWingR);
    this._tintDamage(l.filter((m) => !r.includes(m)), wingL);
    this._tintDamage(r.filter((m) => !l.includes(m)), wingR);
    this._tintDamage(l.filter((m) => r.includes(m)), Math.max(wingL, wingR));
    this._breakWing(wingL, wingR);
  }

  /** Hide the wing pieces whose stage is reached; pieces that break off during a run fly away as debris. */
  _breakWing(wingL, wingR) {
    const first = this._wingStage == null;
    this._wingStage = [wingL, wingR];
    for (const { mesh, side, min } of this._wingParts || []) {
      const broken = (side < 0 ? wingL : wingR) >= min;
      if (broken && mesh.visible && !first && !this._pit) this._spawnDebris(mesh, side);
      mesh.visible = !broken;
    }
  }

  _spawnDebris(mesh, side) {
    mesh.updateWorldMatrix(true, false);
    const obj = mesh.clone();
    const mats = this._materials(mesh).map((m) => {
      const c = this._cloneMat(m);
      c.transparent = true;
      return c;
    });
    obj.material = Array.isArray(mesh.material) ? mats : mats[0];
    mesh.matrixWorld.decompose(obj.position, obj.quaternion, obj.scale);
    this.scene.add(obj);
    const metre = (this._half.f * 2) / CAR_LENGTH_M;
    const pivot = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    this._debris.push({
      obj,
      mats,
      start: null,
      from: obj.position.clone(),
      pivot,
      rot: obj.quaternion.clone(),
      spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, side * 0.8).normalize(),
      vel: new THREE.Vector3()
        .addScaledVector(this._axes.f, -2.2 * metre)
        .addScaledVector(this._axes.r, side * (0.9 + Math.random() * 0.5) * metre)
        .addScaledVector(this._axes.u, 0.9 * metre),
      gravity: 3.2 * metre,
    });
  }

  _tickDebris(now) {
    const q = new THREE.Quaternion();
    const off = new THREE.Vector3();
    this._debris = (this._debris || []).filter((d) => {
      if (d.start == null) d.start = now;
      const s = (now - d.start) / 1000;
      const u = s / (DEBRIS_MS / 1000);
      if (u >= 1) {
        this.scene.remove(d.obj);
        for (const m of d.mats) m.dispose();
        return false;
      }
      // Tumble about the piece's own centre while it follows a short ballistic arc.
      q.setFromAxisAngle(d.spin, s * 7);
      off.copy(d.from).sub(d.pivot).applyQuaternion(q);
      d.obj.position.copy(d.pivot).add(off)
        .addScaledVector(d.vel, s)
        .addScaledVector(this._axes.u, -0.5 * d.gravity * s * s);
      d.obj.quaternion.copy(q).multiply(d.rot);
      const fade = 1 - Math.max(0, (u - 0.45) / 0.55);
      for (const m of d.mats) m.opacity = fade;
      return true;
    });
  }

  _applyTyres(compound, tyreWear = {}) {
    let surfaceDirty = false;
    if (compound != null) {
      const prev = this._compoundId;
      this._applyCompound(compound);
      if (this._compoundId !== prev) surfaceDirty = true;
    }
    for (const c of ["FL", "FR", "RL", "RR"]) {
      if (!Number.isFinite(tyreWear[c])) continue;
      const q = Math.round(tyreWear[c] * 2) / 2;
      if (this._tyreWear[c] !== q) {
        this._tyreWear[c] = q;
        surfaceDirty = true;
      }
    }
    if (surfaceDirty) this._applyTyreSurface();
    const rubberMeshes = new Set();
    for (const item of this._rubber) {
      if (rubberMeshes.has(item.mesh)) continue;
      rubberMeshes.add(item.mesh);
      const wear = Math.max(0, Number(this._tyreWear[item.corner]) || 0);
      this._applySteady([item.mesh], gradient(DAMAGE_STOPS, wear), TYRE_TINT);
    }
    for (const c of ["FL", "FR", "RL", "RR"]) {
      this._clearSteady((this._groups[`tyre${c}`] || []).filter((m) => !rubberMeshes.has(m)));
    }
  }

  /**
   * Plays the tyre change: jack up, wheels off, new compound on, jack down. Call once the car is stopped in its box.
   * With `nose: true` the nose + front wing assembly is swapped as well.
   */
  pitStop({ nose = false } = {}) {
    if (!this._loaded || this._pit || !this._wheels.length) return;
    nose = nose && !!this._nosePivot?.children.length;
    if (this._anim) {
      for (const m of this._anim.meshes) {
        const s = this._steady.get(m);
        if (s) this._setEmissive(m, s.color, s.intensity);
        else this._restore(m);
      }
      this._anim = null;
    }
    const mats = [];
    for (const pivot of nose ? [...this._wheels, this._nosePivot] : this._wheels) {
      pivot.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of this._materials(o)) {
          mats.push({ m, pivot, transparent: m.transparent, opacity: m.opacity });
          m.transparent = true;
        }
      });
    }
    const target = this._center.clone();
    if (nose) target.addScaledVector(this._axes.f, this._half.f * PIT_NOSE_TARGET);
    this._pit = {
      start: null,
      swapped: false,
      pending: null,
      nose,
      noseSwapped: false,
      pendingWing: null,
      mats,
      rootY: this._root.position.y,
      fromPos: this.camera.position.clone(),
      fromTarget: this._target.clone(),
      toPos: target.clone().addScaledVector(
        this._dir(nose ? PIT_NOSE_VIEW : PIT_VIEW),
        this._basePose.dist * (nose ? PIT_NOSE_ZOOM : PIT_ZOOM),
      ),
      toTarget: target,
    };
    this.onFocus?.({ key: "pit", label: nose ? "Pit stop · new nose" : "Pit stop", value: 0 });
  }

  /** Copy of a pivot with its current materials, so the old part can leave while the real pivot gets the new one. */
  _ghostPart(pivot) {
    const obj = pivot.clone(true);
    const mats = [];
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const own = this._materials(o).map((m) => this._cloneMat(m));
      o.material = Array.isArray(o.material) ? own : own[0];
      for (const m of own) mats.push({ m, opacity: m.opacity });
    });
    this.scene.add(obj);
    return { obj, pivot, mats };
  }

  _tickPit(now) {
    const p = this._pit;
    if (p.start == null) p.start = now;
    const t = now - p.start;
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    const metre = (this._half.f * 2) / CAR_LENGTH_M;
    const base = this._basePose;
    const fin = p.nose ? PIT_NOSE : PIT;

    if (t < PIT.camIn) {
      const k = ease(t / PIT.camIn);
      this.camera.position.lerpVectors(p.fromPos, p.toPos, k);
      this._target.lerpVectors(p.fromTarget, p.toTarget, k);
    } else if (t < fin.camBack) {
      this.camera.position.copy(p.toPos);
      this._target.copy(p.toTarget);
    } else {
      const k = ease(clamp01((t - fin.camBack) / fin.camBackDur));
      this.camera.position.lerpVectors(p.toPos, base.pos, k);
      this._target.lerpVectors(p.toTarget, base.target, k);
    }
    this.camera.lookAt(this._target);

    const up = ease(clamp01((t - PIT.jackUp[0]) / (PIT.jackUp[1] - PIT.jackUp[0])));
    const down = ease(clamp01((t - fin.jackDown[0]) / (fin.jackDown[1] - fin.jackDown[0])));
    const lift = PIT_LIFT_M * metre * (up - down);
    this._root.position.y = p.rootY + lift;

    if (!p.swapped && t >= PIT.swap) {
      p.swapped = true;
      p.ghosts = this._wheels.map((pivot) => this._ghostPart(pivot));
      if (p.pending) this._applyTyres(p.pending.compound, p.pending.tyreWear);
    }
    if (p.nose && !p.noseSwapped && t >= PIT_NOSE.swap) {
      p.noseSwapped = true;
      p.noseGhost = this._ghostPart(this._nosePivot);
      this._tintFrontWing(...(p.pendingWing || [0, 0]));
    }

    const outDist = PIT_WHEEL_OUT_M * metre;
    const carry = PIT_CARRY_M * metre;
    const place = (obj, pivot, off, along) => obj.position.copy(pivot.userData.base)
      .addScaledVector(this._axes.r, pivot.userData.side * off * outDist)
      .addScaledVector(this._axes.f, along)
      .addScaledVector(this._axes.u, lift - off * 0.04 * metre);
    const opacityOf = new Map();
    for (const pivot of this._wheels) {
      const corner = pivot.name.replace("wheelPivot_", "");
      const tc = t - (PIT_STAGGER[corner] || 0);
      let off = 0;
      let along = 0;
      let alpha = 1;
      if (!p.swapped) {
        off = ease(clamp01((tc - PIT.off) / PIT.offDur));
      } else if (tc < PIT.on) {
        const u = clamp01((tc - PIT.arrive) / PIT.arriveDur);
        off = 1;
        along = carry * (1 - ease(u));
        alpha = u;
      } else {
        const u = clamp01((tc - PIT.on) / PIT.onDur);
        off = 1 - (1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2);
      }
      place(pivot, pivot, off, along);
      pivot.visible = alpha > 0.001;
      opacityOf.set(pivot, alpha);
    }
    if (p.nose) {
      // Forward off the car, old assembly carried away from the camera, new one brought in from the camera side.
      const noseOut = PIT_NOSE_OUT_M * metre;
      const np = this._nosePivot;
      let fwd = 0;
      let lateral = 0;
      let alpha = 1;
      if (!p.noseSwapped) {
        fwd = ease(clamp01((t - PIT_NOSE.off) / PIT_NOSE.offDur));
      } else if (t < PIT_NOSE.on) {
        const u = clamp01((t - PIT_NOSE.arrive) / PIT_NOSE.arriveDur);
        fwd = 1;
        lateral = carry * (1 - ease(u));
        alpha = u;
      } else {
        fwd = 1 - ease(clamp01((t - PIT_NOSE.on) / PIT_NOSE.onDur));
      }
      np.position.set(0, 0, 0)
        .addScaledVector(this._axes.f, fwd * noseOut)
        .addScaledVector(this._axes.r, lateral)
        .addScaledVector(this._axes.u, lift);
      np.visible = alpha > 0.001;
      opacityOf.set(np, alpha);
      const g = p.noseGhost;
      if (g) {
        const u = clamp01((t - PIT_NOSE.swap) / PIT_NOSE.awayDur);
        g.obj.position.set(0, 0, 0)
          .addScaledVector(this._axes.f, noseOut + carry * 0.35 * ease(u))
          .addScaledVector(this._axes.r, -carry * ease(u))
          .addScaledVector(this._axes.u, lift);
        g.obj.visible = u < 1;
        for (const e of g.mats) e.m.opacity = e.opacity * (1 - clamp01((u - 0.35) / 0.65));
      }
    }
    for (const e of p.mats) e.m.opacity = e.opacity * opacityOf.get(e.pivot);
    for (const g of p.ghosts || []) {
      const corner = g.pivot.name.replace("wheelPivot_", "");
      const u = clamp01((t - (PIT_STAGGER[corner] || 0) - PIT.swap) / PIT.awayDur);
      place(g.obj, g.pivot, 1, -carry * ease(u));
      g.obj.visible = u < 1;
      for (const e of g.mats) e.m.opacity = e.opacity * (1 - clamp01((u - 0.35) / 0.65));
    }

    if (t >= fin.camBack + fin.camBackDur) {
      for (const e of p.mats) {
        e.m.opacity = e.opacity;
        e.m.transparent = e.transparent;
      }
      for (const g of [...(p.ghosts || []), ...(p.noseGhost ? [p.noseGhost] : [])]) {
        this.scene.remove(g.obj);
        for (const e of g.mats) e.m.dispose();
      }
      if (p.nose) {
        this._nosePivot.position.set(0, 0, 0);
        this._nosePivot.visible = true;
      }
      for (const pivot of this._wheels) {
        pivot.position.copy(pivot.userData.base);
        pivot.visible = true;
      }
      this._root.position.y = p.rootY;
      this.camera.position.copy(base.pos);
      this._target.copy(base.target);
      this.camera.lookAt(this._target);
      this._pit = null;
    }
  }

  /** Force a focus animation, e.g. for demos. */
  focus(key, value = 0) {
    if (REGIONS[key]) this._queue.push({ key, value });
  }

  _startNext(now) {
    const next = this._queue.shift();
    if (!next) return;
    const region = REGIONS[next.key];
    const meshes = this._regionMeshes(region);
    const point = this._regionPoint(region, meshes);
    const dist = this._basePose.dist * ZOOM;
    this._anim = {
      start: now,
      meshes,
      point,
      fromPos: this.camera.position.clone(),
      fromTarget: this._target.clone(),
      toPos: point.clone().addScaledVector(this._dir(region.view), dist),
      toTarget: point,
      color: gradient(DAMAGE_TINT_STOPS, next.value),
    };
    this.onFocus?.({ key: next.key, label: region.label, value: next.value });
  }

  _tick(now) {
    if (!this._loaded) return;
    const dt = this._lastTick ? Math.min(0.05, (now - this._lastTick) / 1000) : 0;
    this._lastTick = now;
    this._spinWheels(dt);
    this._scrollTrack(dt);
    if (this._debris?.length) this._tickDebris(now);
    if (this._pit) {
      this._tickPit(now);
      return;
    }
    if (!this._anim && this._queue.length) this._startNext(now);
    const a = this._anim;
    if (!a) return;
    const t = now - a.start;
    const base = this._basePose;
    let glow = 0;
    if (t < T_IN) {
      const k = ease(t / T_IN);
      this.camera.position.lerpVectors(a.fromPos, a.toPos, k);
      this._target.lerpVectors(a.fromTarget, a.toTarget, k);
      glow = k;
    } else if (t < T_IN + T_HOLD) {
      this.camera.position.copy(a.toPos);
      this._target.copy(a.toTarget);
      glow = 1;
    } else if (t < T_IN + T_HOLD + T_OUT) {
      const k = ease((t - T_IN - T_HOLD) / T_OUT);
      this.camera.position.lerpVectors(a.toPos, base.pos, k);
      this._target.lerpVectors(a.toTarget, base.target, k);
      glow = 1 - k;
    } else {
      this.camera.position.copy(base.pos);
      this._target.copy(base.target);
      for (const m of a.meshes) {
        const s = this._steady.get(m);
        if (s) this._setEmissive(m, s.color, s.intensity);
        else this._restore(m);
      }
      this._anim = null;
      this.camera.lookAt(this._target);
      return;
    }
    this.camera.lookAt(this._target);

    // Breathe the part's own damage colour a little brighter; no added lights or white flash.
    const pulse = 0.5 - 0.5 * Math.cos((t / 1000) * Math.PI * 2.4);
    for (const m of a.meshes) {
      const s = this._steady.get(m);
      const color = s?.color ?? a.color;
      const baseI = s?.intensity ?? DAMAGE_TINT;
      this._setEmissive(m, color, baseI + GLOW_EXTRA * pulse * glow);
    }
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this._resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
