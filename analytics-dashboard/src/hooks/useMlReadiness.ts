import { useEffect, useState } from "react";
import { fetchCorpusMlReadiness, fetchSessionMlReadiness } from "../api/client";
import type { CorpusMlReadiness, SessionMlReadiness } from "../types";

export function useCorpusMlReadiness() {
  const [data, setData] = useState<CorpusMlReadiness | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const corpus = await fetchCorpusMlReadiness(100);
        if (!cancelled) setData(corpus);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load corpus");
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { data, loading, error };
}

export function useSessionMlReadiness(sessionUid: string | null) {
  const [data, setData] = useState<SessionMlReadiness | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionUid) {
      setData(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const ready = await fetchSessionMlReadiness(sessionUid);
        if (!cancelled) setData(ready);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to score session");
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUid]);

  return { data, loading, error };
}
