import type { TSPoint } from "../types";

/**
 * Reduces point count for pedal charts while keeping sharp edges when throttle/brake change,
 * plus a uniform stride so long straights still draw correctly.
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
  return Array.from(keep)
    .sort((a, b) => a - b)
    .map((i) => points[i]);
}
