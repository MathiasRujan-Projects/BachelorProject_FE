import { useCallback, useEffect, useState } from "react";
import { fetchRaceEvents, fetchSeries, fetchSessionList, fetchSummary } from "../api/client";
import type { RaceEventsResponse, SeriesResponse, SessionListItem, SummaryResponse } from "../types";

export interface SessionBundle {
  driver: SeriesResponse;
  tyre: SeriesResponse;
  strategy: SeriesResponse;
  race: SeriesResponse;
  motion: SeriesResponse;
  summary: SummaryResponse;
  events: RaceEventsResponse;
}

const MAX = {
  driver: 8000,
  tyre: 8000,
  strategy: 8000,
  race: 8000,
  motion: 12000,
};

export function useSessionList() {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchSessionList(100);
      setSessions(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load sessions");
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { sessions, loading, error, reload };
}

export function useSessionAnalytics(sessionUid: string | null, vehicleIdx = -1) {
  const [data, setData] = useState<SessionBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionUid) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [driver, tyre, strategy, race, motion, summary, events] = await Promise.all([
          fetchSeries(sessionUid, "driver-inputs", MAX.driver, vehicleIdx),
          fetchSeries(sessionUid, "tyre-data", MAX.tyre, vehicleIdx),
          fetchSeries(sessionUid, "strategy-data", MAX.strategy, vehicleIdx),
          fetchSeries(sessionUid, "race-state", MAX.race, vehicleIdx),
          fetchSeries(sessionUid, "car-motion", MAX.motion, vehicleIdx),
          fetchSummary(sessionUid, vehicleIdx),
          fetchRaceEvents(sessionUid, vehicleIdx),
        ]);
        if (!cancelled) setData({ driver, tyre, strategy, race, motion, summary, events });
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Load failed");
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUid, vehicleIdx]);

  return { data, loading, error };
}
