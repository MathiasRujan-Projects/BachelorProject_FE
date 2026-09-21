import { formatDeltaMs, formatLapTimeMs } from "../format";
import type { SectorTiming } from "../types";
import { Panel } from "./Panel";

export function SectorTimes({ sectors, demo }: { sectors: [SectorTiming, SectorTiming, SectorTiming]; demo?: boolean }) {
  return (
    <Panel title="Sector times" origin={demo ? "demo" : "live"} className="figma-sectors-panel">
      <div className="figma-sectors">
        {sectors.map((s, i) => (
          <div key={i}>
            <p className="figma-k">S{i + 1}</p>
            <p>
              {formatLapTimeMs(s.currentMs).replace(/^0:/, "")} / {formatLapTimeMs(s.bestMs).replace(/^0:/, "")} /{" "}
              <span className={s.deltaMs > 0 ? "is-bad" : "is-good"}>{formatDeltaMs(s.deltaMs)}</span>
            </p>
          </div>
        ))}
      </div>
    </Panel>
  );
}
