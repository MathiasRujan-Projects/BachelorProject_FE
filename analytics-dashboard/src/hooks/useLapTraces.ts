import { useEffect, useMemo, useRef, useState } from "react";
import { fetchSeries } from "../api/client";
import type { SeriesResponse, TSPoint } from "../types";
import { buildLapTrace, type LapInfo, type LapTrace } from "../util/lapCompare";
import { timeWindowForLap } from "../util/lapFilter";

/** A lap is a few thousand rows even at full rate, so nothing gets thinned out. */
const MAX_ROWS = 20000;
/** The lap window comes from the thinned race series, so read a little either side. */
const MARGIN_S = 3;

function absolute(res: SeriesResponse): TSPoint[] {
  return res.points.map((p) => ({ ...p, t: res.time_origin_session_time + Number(p.t) }));
}

interface Options {
  sessionUid: string | null;
  vehicleIdx: number;
  laps: LapInfo[];
  /** Thinned whole-race series, used only to find where each lap sits in time. */
  race: TSPoint[];
  raceOrigin: number;
}

/** Fetches full-rate telemetry for each selected lap and keeps it, so toggling a lap never refetches. */
export function useLapTraces({ sessionUid, vehicleIdx, laps, race, raceOrigin }: Options) {
  const cache = useRef(new Map<string, LapTrace | null>());
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keyOf = (lap: number) => `${sessionUid}:${vehicleIdx}:${lap}`;
  const lapKey = laps.map((l) => l.lap).join(",");

  useEffect(() => {
    if (!sessionUid) return;
    const missing = laps.filter((l) => !cache.current.has(keyOf(l.lap)));
    if (!missing.length) {
      setLoading(false);
      return;
    }

    const ac = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all(
      missing.map(async (info) => {
        const w = timeWindowForLap(race, info.lap);
        if (!w) {
          cache.current.set(keyOf(info.lap), null);
          return;
        }
        const tMin = raceOrigin + w.t0 - MARGIN_S;
        const tMax = raceOrigin + w.t1 + MARGIN_S;
        const [rs, mo] = await Promise.all([
          fetchSeries(sessionUid, "race-state", MAX_ROWS, vehicleIdx, { tMin, tMax, signal: ac.signal }),
          fetchSeries(sessionUid, "car-motion", MAX_ROWS, vehicleIdx, { tMin, tMax, signal: ac.signal }),
        ]);
        if (ac.signal.aborted) return;
        cache.current.set(keyOf(info.lap), buildLapTrace(info, absolute(rs), absolute(mo)));
      }),
    )
      .then(() => {
        if (!ac.signal.aborted) setVersion((v) => v + 1);
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setError(e instanceof Error ? e.message : "Could not load lap telemetry");
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUid, vehicleIdx, lapKey, race, raceOrigin]);

  const traces = useMemo(
    () =>
      laps
        .map((l) => cache.current.get(keyOf(l.lap)))
        .filter((t): t is LapTrace => t != null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lapKey, version, sessionUid, vehicleIdx],
  );

  return { traces, loading, error };
}
