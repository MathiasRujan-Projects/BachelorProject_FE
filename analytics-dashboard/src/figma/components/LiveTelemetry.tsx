import { FIGMA_THRESHOLDS } from "../thresholds";
import type { TelemetrySnapshot } from "../types";
import { Panel } from "./Panel";
import { formatInt } from "../format";

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="figma-bar">
      <i className={`figma-bar__fill figma-bar__fill--${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function LiveTelemetry({ snap, demo }: { snap: TelemetrySnapshot; demo?: boolean }) {
  return (
    <Panel title="Live telemetry" origin={demo ? "demo" : "live"} className="figma-live-panel">
      <div className="figma-live-grid">
        <div>
          <span>Speed</span>
          <strong>{Math.round(snap.speedKph)} km/h</strong>
        </div>
        <div>
          <span>Gear</span>
          <strong>{snap.gear}</strong>
        </div>
        <div className="figma-live-grid--wide">
          <span>RPM {formatInt(snap.rpm)}</span>
          <Bar value={snap.rpm} max={FIGMA_THRESHOLDS.telemetry.rpmMax} tone="rpm" />
        </div>
        <div className="figma-live-grid--wide">
          <span>Throttle {Math.round(snap.throttlePct)}%</span>
          <Bar value={snap.throttlePct} max={100} tone="ok" />
        </div>
        <div className="figma-live-grid--wide">
          <span>Brake {Math.round(snap.brakePct)}%</span>
          <Bar value={snap.brakePct} max={100} tone="bad" />
        </div>
        <div>
          <span>DRS</span>
          <strong className={snap.drsOpen ? "is-good" : ""}>{snap.drsOpen ? "OPEN" : "CLOSED"}</strong>
        </div>
        <div className="figma-live-grid--wide">
          <span>ERS deploy {Math.round(snap.ersDeployPct)}%</span>
          <Bar value={snap.ersDeployPct} max={100} tone="ers" />
        </div>
        <div className="figma-live-grid--wide">
          <span>Fuel {snap.fuelRemainingKg.toFixed(1)} kg</span>
          <Bar value={snap.fuelRemainingKg} max={110} tone="fuel" />
        </div>
      </div>
    </Panel>
  );
}
