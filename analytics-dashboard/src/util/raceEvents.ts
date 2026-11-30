import type { RaceEventMarker, RaceEventPeriod, TSPoint } from "../types";

export interface ChartPeriod extends RaceEventPeriod {
  start: number;
  end: number;
  /** When formation laps were merged across laps, the last lap in the span. */
  lap_end?: number | null;
}

export interface ChartMarker extends RaceEventMarker {
  t: number;
}

const GAP_S = 10;
const FORMATION_COALESCE_GAP_S = 10;

function lapNum(p: RaceEventPeriod): number | null {
  const lap = p.lap;
  return lap != null && Number.isFinite(Number(lap)) ? Number(lap) : null;
}

function shouldMergeFormation(prev: RaceEventPeriod, next: RaceEventPeriod): boolean {
  const gap = next.start - prev.end;
  return Number.isFinite(gap) && gap <= FORMATION_COALESCE_GAP_S;
}

/** Merge consecutive formation-lap pulses (0–1s) or periods within a short gap into one span. */
export function coalesceFormationPeriods(periods: RaceEventPeriod[]): RaceEventPeriod[] {
  if (periods.length < 2) return periods;
  const sorted = [...periods].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: RaceEventPeriod[] = [];

  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last?.kind === "formation_safety_car" && p.kind === "formation_safety_car" && shouldMergeFormation(last, p)) {
      const chart = last as ChartPeriod;
      last.end = Math.max(last.end, p.end);
      const laps = [lapNum(chart), chart.lap_end, lapNum(p)].filter((n): n is number => n != null);
      if (laps.length) {
        last.lap = Math.min(...laps);
        chart.lap_end = Math.max(...laps);
      } else if (last.lap == null) {
        last.lap = p.lap;
      }
      continue;
    }
    out.push({ ...p });
  }
  return out;
}

export function formatPeriodLapSpan(p: ChartPeriod): string | null {
  const a = lapNum(p);
  const b = p.lap_end ?? a;
  if (a == null && b == null) return null;
  if (a != null && b != null && b !== a) return `Lap ${a}–${b}`;
  if (a != null) return `Lap ${a}`;
  if (b != null) return `Lap ${b}`;
  return null;
}

export function toChartEvents(
  periods: RaceEventPeriod[],
  markers: RaceEventMarker[],
  origin: number,
): { periods: ChartPeriod[]; markers: ChartMarker[] } {
  const merged = coalesceFormationPeriods(periods);
  return {
    periods: merged.map((p) => {
      const chart: ChartPeriod = {
        ...p,
        start: p.start - origin,
        end: p.end - origin,
      };
      const lapEnd = (p as ChartPeriod).lap_end;
      if (lapEnd != null) chart.lap_end = lapEnd;
      return chart;
    }),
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
