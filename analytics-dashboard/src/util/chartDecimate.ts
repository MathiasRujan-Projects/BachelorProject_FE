import type { TSPoint } from "../types";

/** Roughly one point per horizontal pixel of a wide chart; SVG cost grows with point count. */
export const DISPLAY_MAX = 1600;

function isGapRow(p: TSPoint): boolean {
  for (const [k, v] of Object.entries(p)) {
    if (k !== "t" && v != null) return false;
  }
  return true;
}

/**
 * Min/max envelope decimation: each bucket becomes two rows holding the per-key minimum and
 * maximum, so spikes (tyre temps, kerb hits) survive. Gap rows from `breakAtGaps` are kept
 * so line breaks stay in place.
 */
export function envelopeDecimate(points: TSPoint[], maxPoints = DISPLAY_MAX): TSPoint[] {
  if (points.length <= maxPoints) return points;
  const bucketSize = Math.ceil(points.length / Math.max(1, Math.floor(maxPoints / 2)));
  const out: TSPoint[] = [];
  let bucket: TSPoint[] = [];

  const flush = () => {
    if (!bucket.length) return;
    if (bucket.length <= 2) {
      out.push(...bucket);
      bucket = [];
      return;
    }
    const lo: TSPoint = { ...bucket[0] };
    const hi: TSPoint = { ...bucket[0], t: bucket[bucket.length >> 1].t };
    for (const row of bucket) {
      for (const [k, v] of Object.entries(row)) {
        if (k === "t" || typeof v !== "number" || !Number.isFinite(v)) continue;
        const l = lo[k];
        const h = hi[k];
        if (typeof l !== "number" || v < l) lo[k] = v;
        if (typeof h !== "number" || v > h) hi[k] = v;
      }
    }
    out.push(lo, hi);
    bucket = [];
  };

  for (const p of points) {
    if (isGapRow(p)) {
      flush();
      out.push(p);
      continue;
    }
    bucket.push(p);
    if (bucket.length >= bucketSize) flush();
  }
  flush();
  return out;
}

/**
 * Reduces point count for pedal charts while keeping sharp edges when throttle/brake change,
 * plus a uniform stride so long straights still draw correctly. Over a whole race the pedals
 * change almost every sample, so that case falls back to the envelope.
 */
export function decimatePedalSeries(points: TSPoint[], maxPoints: number): TSPoint[] {
  if (points.length <= maxPoints) return points;
  const n = points.length;
  const stride = Math.max(1, Math.floor(n / maxPoints));
  const keep = new Set<number>([0, n - 1]);
  let prevTh = Number.NaN;
  let prevBr = Number.NaN;
  for (let i = 0; i < n; i++) {
    const th = Number(points[i].throttle);
    const br = Number(points[i].brake);
    if (i % stride === 0) keep.add(i);
    if (i > 0 && (th !== prevTh || br !== prevBr)) {
      keep.add(i - 1);
      keep.add(i);
    }
    prevTh = th;
    prevBr = br;
  }
  if (keep.size > maxPoints * 1.25) return envelopeDecimate(points, maxPoints);
  return Array.from(keep)
    .sort((a, b) => a - b)
    .map((i) => points[i]);
}
