import type { RaceEventMarker, RaceEventPeriod, TSPoint } from "../types";

export interface ChartPeriod extends RaceEventPeriod {
  start: number;
  end: number;
}

export interface ChartMarker extends RaceEventMarker {
  t: number;
}

const GAP_S = 10;

export function toChartEvents(
  periods: RaceEventPeriod[],
  markers: RaceEventMarker[],
  origin: number,
): { periods: ChartPeriod[]; markers: ChartMarker[] } {
  return {
    periods: periods.map((p) => ({ ...p, start: p.start - origin, end: p.end - origin })),
    markers: markers.map((m) => ({ ...m, t: m.t - origin })),
  };
}

export function filterEventsByWindow(
  periods: ChartPeriod[],
  markers: ChartMarker[],
  w: { t0: number; t1: number } | null,
): { periods: ChartPeriod[]; markers: ChartMarker[] } {
  if (!w) return { periods, markers };
  return {
    periods: periods.filter((p) => p.end >= w.t0 && p.start <= w.t1),
    markers: markers.filter((m) => m.t >= w.t0 && m.t <= w.t1),
  };
}

/** Insert a null sample in long gaps (red-flag stoppages) so Recharts does not draw a line across them. */
export function breakAtGaps(points: TSPoint[], minGap = GAP_S): TSPoint[] {
  if (points.length < 2) return points;
  const out: TSPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const dt = Number(cur.t) - Number(prev.t);
    if (Number.isFinite(dt) && dt > minGap) {
      const blank: TSPoint = { t: Number(prev.t) + Math.min(0.05, dt / 2) };
      for (const key of Object.keys(prev)) {
        if (key !== "t") blank[key] = null;
      }
      out.push(blank);
    }
    out.push(cur);
  }
  return out;
}

export function formatEventDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s ? `${m}m ${s}s` : `${m}m`;
}
