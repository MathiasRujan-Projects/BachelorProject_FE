import { formatDeltaMs, formatLapTimeMs } from "../format";
import type { LapTiming } from "../types";
import { Panel } from "./Panel";

export function LapTimingPanel({ timing, demo }: { timing: LapTiming; demo?: boolean }) {
  const deltaClass = timing.deltaMs < 0 ? "is-good" : timing.deltaMs > 0 ? "is-bad" : "";
  return (
    <Panel title="Lap times" origin={demo ? "demo" : "live"}>
      <dl className="figma-kv">
        <div>
          <dt>Current</dt>
          <dd>{formatLapTimeMs(timing.currentLapMs)}</dd>
        </div>
        <div>
          <dt>Last lap</dt>
          <dd>{formatLapTimeMs(timing.lastLapMs)}</dd>
        </div>
        <div>
          <dt>Best lap</dt>
          <dd>{formatLapTimeMs(timing.bestLapMs)}</dd>
        </div>
        <div>
          <dt>Delta</dt>
          <dd className={deltaClass}>{formatDeltaMs(timing.deltaMs)}</dd>
        </div>
      </dl>
    </Panel>
  );
}
