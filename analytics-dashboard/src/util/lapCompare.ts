import type { TSPoint } from "../types";

/** One driven lap, with the time the game reported for it. */
export interface LapInfo {
  lap: number;
  timeMs: number;
  /** The car was in the pit lane at some point during this lap. */
  pit: boolean;
}

/**
 * Everything needed to replay one lap against another.
 * `el*` arrays are seconds since the car crossed the line that started the lap.
 */
export interface LapTrace {
  lap: number;
  timeS: number;
  pit: boolean;
  /** Motion samples: elapsed time and world position (x/z plane). */
  el: number[];
  x: number[];
  z: number[];
  /** Race-state samples: elapsed time and metres driven since the line (strictly increasing). */
  rEl: number[];
  rDist: number[];
  /** Metres covered by the lap. */
  length: number;
}

export interface DeltaRow {
  d: number;
  [key: string]: number;
}

/**
 * The game reports `last_lap_time` once a lap is finished, so on lap N+1 it holds the time of lap N.
 * The existing lap-time chart keys it by the lap it was read on; this keys it by the lap that was driven.
 */
export function lapInfoFromRace(race: TSPoint[]): LapInfo[] {
  const times = new Map<number, number>();
  const pit = new Set<number>();
  for (const p of race) {
    const ln = Number(p.lap_number);
    if (!(ln > 0)) continue;
    if (Number(p.pit_status ?? 0) > 0) pit.add(ln);
    const lt = Number(p.last_lap_time);
    if (ln >= 2 && lt > 500) times.set(ln - 1, lt);
  }
  return Array.from(times.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([lap, timeMs]) => ({ lap, timeMs, pit: pit.has(lap) }));
}

/** Linear interpolation, clamped to the ends. `xs` must be ascending. */
export function interp(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (n === 0) return Number.NaN;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const span = xs[hi] - xs[lo];
  const f = span > 0 ? (x - xs[lo]) / span : 0;
  return ys[lo] + (ys[hi] - ys[lo]) * f;
}

/**
 * Builds a lap trace from full-rate race-state and car-motion rows.
 * Row times (`t`) must already be absolute session time.
 */
export function buildLapTrace(info: LapInfo, race: TSPoint[], motion: TSPoint[]): LapTrace | null {
  const rows = race
    .filter(
      (p) =>
        Number(p.lap_number) === info.lap &&
        Number(p.current_lap_time) > 0 &&
        Number.isFinite(Number(p.t)) &&
        Number.isFinite(Number(p.lap_distance)),
    )
    .sort((a, b) => Number(a.t) - Number(b.t));
  if (rows.length < 5) return null;

  // The lap clock is the most exact marker of when the line was crossed. Take the median to shrug off outliers.
  const offsets = rows.map((p) => Number(p.t) - Number(p.current_lap_time) / 1000).sort((a, b) => a - b);
  const start = offsets[offsets.length >> 1];

  const rEl: number[] = [];
  const rDist: number[] = [];
  let lastDist = Number.NEGATIVE_INFINITY;
  for (const p of rows) {
    const dist = Number(p.lap_distance);
    if (dist <= lastDist + 0.01) continue;
    rEl.push(Number(p.t) - start);
    rDist.push(dist);
    lastDist = dist;
  }
  if (rEl.length < 5) return null;

  const timeS = info.timeMs > 0 ? info.timeMs / 1000 : rEl[rEl.length - 1];

  const el: number[] = [];
  const x: number[] = [];
  const z: number[] = [];
  for (const p of motion) {
    const t = Number(p.t) - start;
    const px = Number(p.pos_x);
    const pz = Number(p.pos_z);
    if (!Number.isFinite(t) || !Number.isFinite(px) || !Number.isFinite(pz)) continue;
    if (t < -0.3 || t > timeS + 0.3) continue;
    el.push(t);
    x.push(px);
    z.push(pz);
  }
  if (el.length < 5) return null;

  return {
    lap: info.lap,
    timeS,
    pit: info.pit,
    el,
    x,
    z,
    rEl,
    rDist,
    length: rDist[rDist.length - 1],
  };
}

/** Where the car is `tau` seconds into its lap. Waits at the line once the lap is over. */
export function posAt(trace: LapTrace, tau: number): { x: number; z: number } {
  const e = Math.min(Math.max(tau, 0), trace.timeS);
  return { x: interp(trace.el, trace.x, e), z: interp(trace.el, trace.z, e) };
}

/** Metres driven after `tau` seconds. */
export function distAtTime(trace: LapTrace, tau: number): number {
  return interp(trace.rEl, trace.rDist, Math.min(Math.max(tau, 0), trace.timeS));
}

/** Seconds into the lap at which the car reached `dist` metres. */
export function timeAtDist(trace: LapTrace, dist: number): number {
  return interp(trace.rDist, trace.rEl, dist);
}

/** Direction of travel in world space (radians, maths convention on the x/z plane), or null when standing still. */
export function headingAt(trace: LapTrace, tau: number): number | null {
  const a = posAt(trace, tau - 0.4);
  const b = posAt(trace, tau + 0.4);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.hypot(dx, dz) < 0.5) return null;
  return Math.atan2(dz, dx);
}

/** Seconds a lap is behind the reference when the reference is `refTau` seconds in. Positive means slower. */
export function liveGap(ref: LapTrace, other: LapTrace, refTau: number): number {
  const d = distAtTime(ref, refTau);
  return timeAtDist(other, d) - Math.min(Math.max(refTau, 0), ref.timeS);
}

/** Metres the other car is behind the reference at the same moment of the lap. */
export function liveDistanceBehind(ref: LapTrace, other: LapTrace, tau: number): number {
  return distAtTime(ref, tau) - distAtTime(other, tau);
}

/** Time lost or gained against the reference at every `step` metres of the lap. */
export function deltaSeries(ref: LapTrace, others: LapTrace[], step = 10): DeltaRow[] {
  if (!others.length) return [];
  const len = Math.min(ref.length, ...others.map((o) => o.length));
  const rows: DeltaRow[] = [];
  for (let d = 0; d <= len; d += step) {
    const row: DeltaRow = { d };
    const base = timeAtDist(ref, d);
    for (const o of others) row[`l${o.lap}`] = timeAtDist(o, d) - base;
    rows.push(row);
  }
  return rows;
}
