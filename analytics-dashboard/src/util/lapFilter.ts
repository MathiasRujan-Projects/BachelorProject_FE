import type { TSPoint } from "../types";

export function timeWindowForLap(race: TSPoint[], lap: number | "all"): { t0: number; t1: number } | null {
  if (lap === "all") return null;
  const pts = race.filter((p) => Number(p.lap_number) === lap);
  if (!pts.length) return null;
  const ts = pts.map((p) => Number(p.t)).filter((t) => Number.isFinite(t));
  if (!ts.length) return null;
  return { t0: Math.min(...ts), t1: Math.max(...ts) };
}

export function filterByTimeWindow(series: TSPoint[], w: { t0: number; t1: number } | null): TSPoint[] {
  if (!w) return series;
  return series.filter((p) => {
    const t = Number(p.t);
    return t >= w.t0 && t <= w.t1;
  });
}

/** X-axis range so a filtered lap fills the chart instead of sitting on a 0…session-end scale. */
export function timeAxisDomain(
  window: { t0: number; t1: number } | null,
  series: TSPoint[],
): [number, number] {
  const fromSeries = (): [number, number] | null => {
    const ts = series.map((p) => Number(p.t)).filter((t) => Number.isFinite(t));
    if (!ts.length) return null;
    return [Math.min(...ts), Math.max(...ts)];
  };
  const span =
    window ??
    (() => {
      const s = fromSeries();
      return s ? { t0: s[0], t1: s[1] } : null;
    })();
  if (!span) return [0, 1];
  const width = span.t1 - span.t0;
  if (!Number.isFinite(width) || width <= 0) {
    return [span.t0, span.t0 + 1];
  }
  const pad = Math.max(0.25, width * 0.02);
  return [span.t0 - pad, span.t1 + pad];
}

export function filterPitMarkers(marks: number[], w: { t0: number; t1: number } | null): number[] {
  if (!w) return marks;
  return marks.filter((t) => t >= w.t0 && t <= w.t1);
}

export function uniqueLapsDescending(race: TSPoint[]): number[] {
  const s = new Set<number>();
  for (const p of race) {
    const ln = Number(p.lap_number);
    if (ln > 0) s.add(ln);
  }
  return Array.from(s).sort((a, b) => b - a);
}

export function pitStopMarkers(race: TSPoint[]): number[] {
  const out: number[] = [];
  let prev = 0;
  for (const p of race) {
    const ps = Number(p.pit_status ?? 0);
    if (ps > 0 && prev === 0) out.push(Number(p.t));
    prev = ps;
  }
  return out;
}
