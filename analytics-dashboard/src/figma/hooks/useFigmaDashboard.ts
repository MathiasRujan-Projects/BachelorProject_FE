import { useEffect, useRef, useState } from "react";
import { mergeLiveIntoFigma } from "../data/adapters";
import type { FigmaDashboardState, RaceControlFlag, TelemetryChartPoint } from "../types";

function wsUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.hostname}:8000/ws`;
}

function telemetryUrl(): string {
  const v = import.meta.env.VITE_API_URL;
  if (typeof v === "string" && v.trim()) return `${v.trim().replace(/\/$/, "")}/telemetry`;
  if (import.meta.env.DEV) return "/telemetry";
  return "http://127.0.0.1:8000/telemetry";
}

export function useFigmaDashboard(flagOverride: RaceControlFlag | null) {
  const [state, setState] = useState<FigmaDashboardState>(() => mergeLiveIntoFigma(null, { flagOverride }));
  const [connected, setConnected] = useState(false);
  const chartBuf = useRef<TelemetryChartPoint[]>([]);

  useEffect(() => {
    let stopped = false;
    let ws: WebSocket | null = null;
    let poll: number | undefined;

    const apply = (raw: Record<string, unknown>) => {
      const lap = (raw.lap && typeof raw.lap === "object" ? raw.lap : {}) as Record<string, unknown>;
      const driver = (raw.driver_inputs && typeof raw.driver_inputs === "object" ? raw.driver_inputs : {}) as Record<
        string,
        unknown
      >;
      const dist = Number(lap.lap_distance_m ?? 0);
      if (Number.isFinite(dist)) {
        const throttle = Number(driver.throttle ?? raw.throttle ?? 0);
        const brake = Number(driver.brake ?? raw.brake ?? 0);
        chartBuf.current.push({
          distanceM: dist,
          speed: Number(raw.speed ?? 0),
          throttle: throttle <= 1 ? throttle * 100 : throttle,
          brake: brake <= 1 ? brake * 100 : brake,
          steering: Number(driver.steer ?? 0),
          rpm: Number(driver.engine_rpm ?? 0),
        });
        if (chartBuf.current.length > 400) chartBuf.current = chartBuf.current.slice(-400);
      }
      setState(
        mergeLiveIntoFigma(raw, {
          flagOverride,
          chartLive: chartBuf.current.length > 12 ? [...chartBuf.current] : undefined,
        }),
      );
    };

    const startPoll = () => {
      const tick = async () => {
        try {
          const res = await fetch(telemetryUrl());
          if (!res.ok) throw new Error(String(res.status));
          const json = (await res.json()) as Record<string, unknown>;
          if (!stopped) {
            setConnected(true);
            apply(json);
          }
        } catch {
          if (!stopped) {
            setConnected(false);
            setState(mergeLiveIntoFigma(null, { flagOverride }));
          }
        }
      };
      void tick();
      poll = window.setInterval(() => void tick(), 250);
    };

    try {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        if (!stopped) setConnected(true);
      };
      ws.onmessage = (ev) => {
        try {
          apply(JSON.parse(String(ev.data)) as Record<string, unknown>);
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
      ws.onclose = () => {
        if (stopped) return;
        setConnected(false);
        startPoll();
      };
    } catch {
      startPoll();
    }

    return () => {
      stopped = true;
      ws?.close();
      if (poll) window.clearInterval(poll);
    };
  }, [flagOverride]);

  return { state, connected };
}
