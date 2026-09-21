import { conditionLabel, damageLevel, tyrePressureLevel, tyreTempLevel, tyreWearLevel } from "../thresholds";
import type { TyreStatus } from "../types";
import { TyreCompoundImage } from "./TyreCompoundImage";

const LABELS: Record<TyreStatus["corner"], string> = {
  FL: "Front Left",
  FR: "Front Right",
  RL: "Rear Left",
  RR: "Rear Right",
};

function Stat({ label, value, level }: { label: string; value: string; level: string }) {
  return (
    <div className={`figma-stat figma-stat--${level}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function TyreStatusCard({
  tyre,
  active,
  onSelect,
}: {
  tyre: TyreStatus;
  active?: boolean;
  onSelect?: () => void;
}) {
  const wear = tyreWearLevel(tyre.wearPct);
  const surface = tyreTempLevel(tyre.surfaceTempC);
  const inner = tyre.innerTempC == null ? "normal" : tyreTempLevel(tyre.innerTempC, true);
  const pressure = tyrePressureLevel(tyre.pressurePsi);
  const damage = damageLevel(tyre.damagePct, "tyre");
  return (
    <button
      type="button"
      className={`figma-part-card${active ? " is-active" : ""}`}
      onClick={onSelect}
    >
      <header>
        <span>{LABELS[tyre.corner]}</span>
        <TyreCompoundImage compound={tyre.compound} size="sm" />
      </header>
      <Stat label="Wear" value={`${Math.round(tyre.wearPct)}%`} level={wear} />
      <Stat label="Surface" value={`${Math.round(tyre.surfaceTempC)}°C`} level={surface} />
      <Stat
        label="Inner"
        value={tyre.innerTempC == null ? "—" : `${Math.round(tyre.innerTempC)}°C`}
        level={inner}
      />
      <Stat label="Pressure" value={`${tyre.pressurePsi.toFixed(1)} psi`} level={pressure} />
      <Stat label="Damage" value={`${Math.round(tyre.damagePct)}%`} level={damage} />
    </button>
  );
}

export function WingStatusCard({
  label,
  damagePct,
  active,
  onSelect,
}: {
  label: string;
  damagePct: number;
  active?: boolean;
  onSelect?: () => void;
}) {
  const level = damageLevel(damagePct, "wing");
  return (
    <button type="button" className={`figma-part-card figma-part-card--wing${active ? " is-active" : ""}`} onClick={onSelect}>
      <header>
        <span>{label}</span>
        <em className={`figma-stat--${level}`}>{conditionLabel(level)}</em>
      </header>
      <Stat label="Damage" value={`${Math.round(damagePct)}%`} level={level} />
      <Stat label="Status" value={conditionLabel(level)} level={level} />
    </button>
  );
}
