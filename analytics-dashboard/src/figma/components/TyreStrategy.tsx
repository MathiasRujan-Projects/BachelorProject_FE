import type { StrategyState } from "../types";
import { Panel } from "./Panel";
import { TyreCompoundImage } from "./TyreCompoundImage";
import { TYRE_LABELS } from "../compounds";

export function TyreStrategy({ strategy, demo }: { strategy: StrategyState; demo?: boolean }) {
  return (
    <Panel title="Tyre & strategy" origin={demo ? "demo" : "live"} className="figma-strategy-panel">
      <div className="figma-strategy">
        <div>
          <p className="figma-k">Current</p>
          <TyreCompoundImage compound={strategy.currentCompound} size="lg" />
          <strong className="figma-strategy__name">{TYRE_LABELS[strategy.currentCompound]}</strong>
          <p>Wear {Math.round(strategy.averageWearPct)}%</p>
          <p>Age {strategy.tyreAgeLaps} laps</p>
          <p>Life ~{strategy.estimatedLifeLaps} laps</p>
        </div>
        <div>
          <p className="figma-k">Next</p>
          <TyreCompoundImage compound={strategy.nextCompound} size="lg" />
          <strong className="figma-strategy__name">{TYRE_LABELS[strategy.nextCompound]}</strong>
          <p>
            Pit lap {strategy.pitWindowFrom}–{strategy.pitWindowTo}
          </p>
        </div>
      </div>
    </Panel>
  );
}
