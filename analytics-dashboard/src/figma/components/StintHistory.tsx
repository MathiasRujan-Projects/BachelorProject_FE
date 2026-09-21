import { TYRE_LABELS } from "../compounds";
import type { Stint } from "../types";
import { Panel } from "./Panel";
import { TyreCompoundImage } from "./TyreCompoundImage";

function stintLength(s: Stint): number {
  if (s.lapTo === "current") return Math.max(4, 8);
  return Math.max(1, s.lapTo - s.lapFrom + 1);
}

export function StintHistory({ stints, demo }: { stints: Stint[]; demo?: boolean }) {
  return (
    <Panel title="Stint history" origin={demo ? "demo" : "live"} className="figma-stint-panel">
      <div className="figma-stints">
        {stints.map((s, i) => (
          <div
            key={`${s.compound}-${s.lapFrom}-${i}`}
            className={`figma-stints__seg figma-stints__seg--${s.compound}`}
            style={{ flexGrow: stintLength(s) }}
          >
            <TyreCompoundImage compound={s.compound} size="md" />
            <strong>{TYRE_LABELS[s.compound][0]}</strong>
            <span>
              L{s.lapFrom}–{s.lapTo === "current" ? "now" : s.lapTo}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
