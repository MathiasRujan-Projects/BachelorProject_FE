import { useEffect, useMemo, useRef, useState } from "react";
import { Brush, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fetchSeries } from "../api/client";
import type { TSPoint } from "../types";
import { decimatePedalSeries } from "../util/chartDecimate";
import { C, chartMargin, gridProps, timeLabel, tooltipProps, yAxisProps } from "../util/chartTheme";
import type { ChartMarker, ChartPeriod } from "../util/raceEvents";
import { breakAtGaps } from "../util/raceEvents";
import { Panel } from "./Panel";
import { pitLines, raceEventOverlays } from "./RaceEventOverlays";
import { timeXAxisProps } from "./TimeXAxis";

const OVERVIEW_MAX = 2000;
/** A window this long still fits every 20 Hz sample. Wider than this stays on the thinned series. */
const DETAIL_SPAN_S = 420;
const DETAIL_MAX = 20000;

interface Props {
  driver: TSPoint[];
  pitTs: number[];
  xDomain: [number, number];
  events?: { periods: ChartPeriod[]; markers: ChartMarker[] };
  sessionUid: string | null;
  vehicleIdx: number;
  timeOrigin: number;
}

function covers(points: TSPoint[] | null, t0: number, t1: number): boolean {
  if (!points?.length) return false;
  let first = Number.NaN;
  let last = Number.NaN;
  for (const p of points) {
    const t = Number(p.t);
    if (!Number.isFinite(t)) continue;
    if (!Number.isFinite(first)) first = t;
    last = t;
  }
  return first <= t0 + 0.2 && last >= t1 - 0.2;
}

export function ThrottleBrakeChart({
  driver,
  pitTs,
  xDomain,
  events,
  sessionUid,
  vehicleIdx,
  timeOrigin,
}: Props) {
  const overview = useMemo(() => decimatePedalSeries(driver, OVERVIEW_MAX), [driver]);
  const fullLast = Math.max(0, overview.length - 1);

  /** null = show full overview; after brush interaction, store index range */
  const [range, setRange] = useState<{ start: number; end: number } | null>(null);
  const [detail, setDetail] = useState<TSPoint[] | null>(null);

  useEffect(() => {
    setRange(null);
  }, [overview]);

  const detailRef = useRef(detail);
  detailRef.current = detail;

  const start = range?.start ?? 0;
  const end = Math.min(range?.end ?? fullLast, fullLast);
  const safeStart = Math.min(start, end);

  const visible = useMemo(
    () => (overview.length ? overview.slice(safeStart, end + 1) : []),
    [overview, safeStart, end],
  );

  const chartDomain = useMemo((): [number, number] => {
    if (!visible.length) return xDomain;
    const ts = visible.map((p) => Number(p.t)).filter((t) => Number.isFinite(t));
    if (!ts.length) return xDomain;
    const t0 = Math.min(...ts);
    const t1 = Math.max(...ts);
    if (t1 <= t0) return xDomain;
    return [t0, t1];
  }, [visible, xDomain]);

  const span = chartDomain[1] - chartDomain[0];

  useEffect(() => {
    if (!sessionUid || !Number.isFinite(span) || span <= 0 || span > DETAIL_SPAN_S) return;
    if (covers(detailRef.current, chartDomain[0], chartDomain[1])) return;
    const ac = new AbortController();
    const t0 = chartDomain[0];
    const t1 = chartDomain[1];
    const timer = window.setTimeout(() => {
      void fetchSeries(sessionUid, "driver-inputs", DETAIL_MAX, vehicleIdx, {
        tMin: timeOrigin + t0 - 0.15,
        tMax: timeOrigin + t1 + 0.15,
        signal: ac.signal,
      })
        .then((res) => {
          if (ac.signal.aborted) return;
          const shift = res.time_origin_session_time - timeOrigin;
          setDetail(breakAtGaps(res.points.map((p) => ({ ...p, t: Number(p.t) + shift }))));
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
        });
    }, 160);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [sessionUid, vehicleIdx, timeOrigin, chartDomain[0], chartDomain[1], span, overview]);

  const plotted = useMemo(() => {
    if (!covers(detail, chartDomain[0], chartDomain[1])) return visible;
    return detail!.filter((p) => {
      const t = Number(p.t);
      return t >= chartDomain[0] - 0.05 && t <= chartDomain[1] + 0.05;
    });
  }, [detail, chartDomain, visible]);

  return (
    <Panel
      title="Throttle vs brake"
      className="panel--wide"
      tag={
        <div className="legend">
          <span><i style={{ background: C.throttle }} />Throttle</span>
          <span><i style={{ background: C.brake }} />Brake</span>
        </div>
      }
      hint="Pedal position. A lap uses every sample, so the lift and the brake release keep their slope. Drag the strip to look at one corner."
    >
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={plotted} margin={chartMargin}>
          <CartesianGrid {...gridProps} />
          <XAxis {...timeXAxisProps(chartDomain)} allowDataOverflow />
          <YAxis {...yAxisProps} domain={[0, 1]} ticks={[0, 0.5, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
          <Tooltip {...tooltipProps} labelFormatter={timeLabel} formatter={(v: number) => `${Math.round(v * 100)}%`} />
          {pitLines(pitTs, "tb")}
          {events ? raceEventOverlays(events.periods, events.markers) : null}
          <Line type="linear" dataKey="throttle" name="Throttle" stroke={C.throttle} dot={false} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" isAnimationActive={false} />
          <Line type="linear" dataKey="brake" name="Brake" stroke={C.brake} dot={false} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      {overview.length > 1 && (
        <ResponsiveContainer width="100%" height={54}>
          <LineChart data={overview} margin={{ top: 2, right: 18, left: 52, bottom: 2 }}>
            <XAxis dataKey="t" type="number" domain={xDomain} allowDataOverflow={false} hide tick={false} />
            <YAxis hide domain={[0, 1]} />
            <Line type="linear" dataKey="throttle" stroke={C.throttle} strokeOpacity={0.6} dot={false} strokeWidth={1} isAnimationActive={false} />
            <Line type="linear" dataKey="brake" stroke={C.brake} strokeOpacity={0.6} dot={false} strokeWidth={1} isAnimationActive={false} />
            <Brush
              dataKey="t"
              height={18}
              stroke={C.red}
              fill="rgba(225, 6, 0, 0.08)"
              travellerWidth={7}
              startIndex={safeStart}
              endIndex={end}
              tickFormatter={() => ""}
              onChange={(r) => {
                if (r?.startIndex != null && r?.endIndex != null) {
                  setRange({ start: r.startIndex, end: r.endIndex });
                }
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </Panel>
  );
}
