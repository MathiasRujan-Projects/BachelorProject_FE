import type { ReactNode } from "react";
import type { CarPartId, CarStatus } from "../types";
import { TyreStatusCard, WingStatusCard } from "./TyreStatusCard";

export function CarPartTelemetry({
  car,
  selected,
  onSelect,
  stage,
}: {
  car: CarStatus;
  selected: CarPartId | null;
  onSelect: (id: CarPartId) => void;
  stage: ReactNode;
}) {
  return (
    <div className="figma-car-stage">
      <div className="figma-car-stage__fl">
        <TyreStatusCard tyre={car.tyres.FL} active={selected === "tyreFL"} onSelect={() => onSelect("tyreFL")} />
      </div>
      <div className="figma-car-stage__fr">
        <TyreStatusCard tyre={car.tyres.FR} active={selected === "tyreFR"} onSelect={() => onSelect("tyreFR")} />
      </div>
      <div className="figma-car-stage__3d">{stage}</div>
      <div className="figma-car-stage__rl">
        <TyreStatusCard tyre={car.tyres.RL} active={selected === "tyreRL"} onSelect={() => onSelect("tyreRL")} />
      </div>
      <div className="figma-car-stage__rr">
        <TyreStatusCard tyre={car.tyres.RR} active={selected === "tyreRR"} onSelect={() => onSelect("tyreRR")} />
      </div>
      <div className="figma-car-stage__fw">
        <WingStatusCard
          label="Front Wing"
          damagePct={car.frontWing.damagePct}
          active={selected === "frontWing"}
          onSelect={() => onSelect("frontWing")}
        />
      </div>
      <div className="figma-car-stage__rw">
        <WingStatusCard
          label="Rear Wing"
          damagePct={car.rearWing.damagePct}
          active={selected === "rearWing"}
          onSelect={() => onSelect("rearWing")}
        />
      </div>
    </div>
  );
}
