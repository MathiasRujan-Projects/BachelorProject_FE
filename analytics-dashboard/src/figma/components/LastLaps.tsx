import { formatLapTimeMs } from "../format";
import type { LastLapRow } from "../types";
import { Panel } from "./Panel";
import { TyreCompoundImage } from "./TyreCompoundImage";

export function LastLaps({ rows, demo }: { rows: LastLapRow[]; demo?: boolean }) {
  return (
    <Panel title="Last laps" origin={demo ? "demo" : "live"} className="figma-laps-panel">
      <div className="figma-laps" role="table">
        <div className="figma-laps__row is-head" role="row">
          <span>Lap</span>
          <span>Time</span>
          <span>S1</span>
          <span>S2</span>
          <span>S3</span>
          <span>Tyre</span>
        </div>
        {rows.slice(0, 5).map((r) => (
          <div
            key={r.lap}
            className={`figma-laps__row${r.personalBest ? " is-pb" : ""}${r.invalid ? " is-invalid" : ""}${r.pit ? " is-pit" : ""}${r.sc ? " is-sc" : ""}`}
            role="row"
          >
            <span>{r.lap}</span>
            <span>{r.lapTimeMs ? formatLapTimeMs(r.lapTimeMs) : "—"}</span>
            <span>{r.s1Ms ? formatLapTimeMs(r.s1Ms).replace(/^0:/, "") : "—"}</span>
            <span>{r.s2Ms ? formatLapTimeMs(r.s2Ms).replace(/^0:/, "") : "—"}</span>
            <span>{r.s3Ms ? formatLapTimeMs(r.s3Ms).replace(/^0:/, "") : "—"}</span>
            <span>
              <TyreCompoundImage compound={r.compound} size="xs" />
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
