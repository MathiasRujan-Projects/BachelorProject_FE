import type { TSPoint } from "../types";

export function timeWindowForLap(race: TSPoint[], lap: number | "all"): { t0: number; t1: number } | null {
  if (lap === "all") return null;
  const pts = race.filter((p) => Number(p.lap_number) === lap);
  if (!pts.length) return null;
  const ts = pts.map((p) => Number(p.t));
  return { t0: Math.min(...ts), t1: Math.max(...ts) };
}

export function filterByTimeWindow(series: TSPoint[], w: { t0: number; t1: number } | null): TSPoint[] {
  if (!w) return series;
  return series.filter((p) => {
    const t = Number(p.t);
    return t >= w.t0 && t <= w.t1;
  });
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
