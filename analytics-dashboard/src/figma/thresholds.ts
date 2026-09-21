import type { ConditionLevel } from "./types";

/** Centralised condition bands. UI components must read from here. */
export const FIGMA_THRESHOLDS = {
  tyre: {
    wearPct: { warning: 40, alert: 60, critical: 75 },
    surfaceTempC: { warning: 88, alert: 100, critical: 110 },
    innerTempC: { warning: 100, alert: 115, critical: 125 },
    pressurePsi: { low: 20.8, high: 24.2 },
    damagePct: { warning: 8, alert: 15, critical: 25 },
  },
  wing: {
    damagePct: { warning: 8, alert: 15, critical: 25 },
  },
  telemetry: {
    rpmRedline: 12000,
    rpmMax: 15000,
    throttleWarn: 98,
    brakeWarn: 95,
    fuelLowPct: 12,
    ersLowPct: 15,
  },
} as const;

export function levelFromBands(value: number, warning: number, alert: number, critical: number): ConditionLevel {
  if (value >= critical) return "critical";
  if (value >= alert) return "alert";
  if (value >= warning) return "warning";
  return "normal";
}

export function levelFromBand(value: number, low: number, high: number): ConditionLevel {
  if (value < low - 1 || value > high + 1) return "critical";
  if (value < low || value > high) return "warning";
  return "normal";
}

export function tyreWearLevel(wearPct: number): ConditionLevel {
  const b = FIGMA_THRESHOLDS.tyre.wearPct;
  return levelFromBands(wearPct, b.warning, b.alert, b.critical);
}

export function tyreTempLevel(tempC: number, inner = false): ConditionLevel {
  const band = inner ? FIGMA_THRESHOLDS.tyre.innerTempC : FIGMA_THRESHOLDS.tyre.surfaceTempC;
  return levelFromBands(tempC, band.warning, band.alert, band.critical);
}

export function tyrePressureLevel(psi: number): ConditionLevel {
  return levelFromBand(psi, FIGMA_THRESHOLDS.tyre.pressurePsi.low, FIGMA_THRESHOLDS.tyre.pressurePsi.high);
}

export function damageLevel(pct: number, kind: "tyre" | "wing" = "tyre"): ConditionLevel {
  const band = kind === "wing" ? FIGMA_THRESHOLDS.wing.damagePct : FIGMA_THRESHOLDS.tyre.damagePct;
  return levelFromBands(pct, band.warning, band.alert, band.critical);
}

export function conditionLabel(level: ConditionLevel): string {
  if (level === "critical") return "CRITICAL";
  if (level === "alert") return "ALERT";
  if (level === "warning") return "WATCH";
  return "GOOD";
}
