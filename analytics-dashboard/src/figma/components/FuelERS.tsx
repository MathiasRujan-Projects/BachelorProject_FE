import type { FuelErsState } from "../types";
import { Panel } from "./Panel";

export function FuelERS({ fuel, demo }: { fuel: FuelErsState; demo?: boolean }) {
  return (
    <Panel title="Fuel & ERS" origin={demo ? "demo" : "live"} className="figma-fuel-panel">
      <div className="figma-fuel">
        <div>
          <p className="figma-k">Fuel</p>
          <p className="figma-fuel__hero">{fuel.fuelKg.toFixed(1)} kg</p>
          <p>{fuel.fuelPct.toFixed(0)}% remaining</p>
          <p>Est. laps: {fuel.estimatedLaps.toFixed(1)}</p>
          <p>At finish: {fuel.estimatedFinishKg == null ? "—" : `${fuel.estimatedFinishKg.toFixed(1)} kg`}</p>
          <p className={fuel.fuelDeltaKg != null && fuel.fuelDeltaKg < 0 ? "is-bad" : "is-good"}>
            Delta: {fuel.fuelDeltaKg == null ? "—" : `${fuel.fuelDeltaKg.toFixed(2)} kg`}
          </p>
        </div>
        <div>
          <p className="figma-k">ERS</p>
          <p className="figma-fuel__hero">{Math.round(fuel.ersBatteryPct)}%</p>
          <p>Mode: {fuel.ersMode}</p>
          <p>Harvested: {fuel.harvestedJ == null ? "—" : `${(fuel.harvestedJ / 1000).toFixed(0)} kJ`}</p>
          <p>Deployed: {fuel.deployedJ == null ? "—" : `${(fuel.deployedJ / 1000).toFixed(0)} kJ`}</p>
        </div>
      </div>
    </Panel>
  );
}
