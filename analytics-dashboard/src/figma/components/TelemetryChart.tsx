import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TelemetryChartSeries } from "../types";
import { Panel } from "./Panel";

type Channel = "speed" | "throttle" | "brake" | "steering" | "rpm";

const CHANNELS: { id: Channel; label: string }[] = [
  { id: "speed", label: "Speed" },
  { id: "throttle", label: "Throttle" },
  { id: "brake", label: "Brake" },
  { id: "steering", label: "Steering" },
  { id: "rpm", label: "RPM" },
];

export function TelemetryChart({ series, demo }: { series: TelemetryChartSeries; demo?: boolean }) {
  const [channel, setChannel] = useState<Channel>("speed");
  const [show, setShow] = useState({ current: true, best: true, previous: true });

  const data = useMemo(() => {
    const byDist = new Map<number, Record<string, number>>();
    const ingest = (pts: typeof series.current, key: string) => {
      for (const p of pts) {
        const row = byDist.get(p.distanceM) ?? { distanceM: p.distanceM };
        const v = p[channel];
        if (typeof v === "number") row[key] = channel === "steering" ? v : v;
        byDist.set(p.distanceM, row);
      }
    };
    ingest(series.current, "current");
    ingest(series.best, "best");
    ingest(series.previous, "previous");
    return Array.from(byDist.values()).sort((a, b) => a.distanceM - b.distanceM);
  }, [series, channel]);

  return (
    <Panel title="Telemetry graph" origin={demo ? "demo" : "live"} className="figma-chart">
      <div className="figma-chart__tabs">
        {CHANNELS.map((c) => (
          <button key={c.id} type="button" className={channel === c.id ? "is-active" : ""} onClick={() => setChannel(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="figma-chart__toggles">
        {(["current", "best", "previous"] as const).map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={show[k]}
              onChange={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
            />
            {k === "current" ? "Current lap" : k === "best" ? "Best lap" : "Previous lap"}
          </label>
        ))}
      </div>
      <div className="figma-chart__plot">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" />
            <XAxis
              dataKey="distanceM"
              type="number"
              stroke="#8b93a3"
              fontSize={10}
              tickFormatter={(v) => `${Math.round(Number(v))} m`}
            />
            <YAxis stroke="#8b93a3" fontSize={10} domain={["auto", "auto"]} />
            <Tooltip
              contentStyle={{ background: "#0e1116", border: "1px solid #2a3140" }}
              labelFormatter={(v) => `${Math.round(Number(v))} m`}
            />
            <Legend />
            {show.current && (
              <Line type="monotone" dataKey="current" name="Current" stroke="#ff5b3d" dot={false} strokeWidth={1.7} isAnimationActive={false} />
            )}
            {show.best && (
              <Line type="monotone" dataKey="best" name="Best" stroke="#facc15" dot={false} strokeWidth={1.4} isAnimationActive={false} />
            )}
            {show.previous && (
              <Line type="monotone" dataKey="previous" name="Previous" stroke="#6c9eff" dot={false} strokeWidth={1.4} isAnimationActive={false} />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
