import { formatGapMs, signedPosition } from "../format";
import type { PositionState } from "../types";
import { Panel } from "./Panel";

export function PositionPanel({ position, demo }: { position: PositionState; demo?: boolean }) {
  const ch = position.positionChange;
  return (
    <Panel title="Position" origin={demo ? "demo" : "live"} className="figma-position">
      <div className="figma-position__hero">
        <span>P{position.position}</span>
        <small className={ch > 0 ? "is-good" : ch < 0 ? "is-bad" : ""}>{signedPosition(ch)}</small>
      </div>
      <dl className="figma-kv">
        <div>
          <dt>{position.aheadLabel}</dt>
          <dd>{formatGapMs(position.gapAheadMs)}</dd>
        </div>
        <div>
          <dt>{position.behindLabel}</dt>
          <dd>{formatGapMs(position.gapBehindMs)}</dd>
        </div>
      </dl>
    </Panel>
  );
}
