import { formatGapMs } from "../format";
import type { DriverStanding } from "../types";
import { TyreCompoundImage } from "./TyreCompoundImage";

export function Leaderboard({ rows, demo }: { rows: DriverStanding[]; demo?: boolean }) {
  return (
    <section className="figma-panel figma-leaderboard">
      <header className="figma-panel__head">
        <h2>Leaderboard</h2>
        {demo ? <span className="figma-demo-tag">DEMO</span> : null}
      </header>
      <div className="figma-leaderboard__table" role="table">
        <div className="figma-leaderboard__row is-head" role="row">
          <span>#</span>
          <span>Driver</span>
          <span>Gap</span>
          <span>Int</span>
          <span>Tyre</span>
        </div>
        {rows.map((row) => (
          <div
            key={`${row.position}-${row.driverCode}`}
            className={`figma-leaderboard__row${row.isPlayer ? " is-player" : ""}`}
            role="row"
          >
            <span>{row.position}</span>
            <span className="figma-leaderboard__code">{row.driverCode}</span>
            <span>{formatGapMs(row.gapMs, row.position === 1)}</span>
            <span>{formatGapMs(row.intervalMs, row.position === 1)}</span>
            <span>
              <TyreCompoundImage compound={row.compound} size="xs" />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
