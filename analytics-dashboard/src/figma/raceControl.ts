import type { RaceControlFlag, RaceControlState } from "./types";

export const FLAG_META: Record<
  RaceControlFlag,
  { title: string; subtitle: string | null; color: string; glow: string; flash: "none" | "slow" | "fast" | "once" }
> = {
  none: { title: "", subtitle: null, color: "transparent", glow: "transparent", flash: "none" },
  green: {
    title: "GREEN FLAG",
    subtitle: "TRACK CLEAR",
    color: "#22c55e",
    glow: "rgba(34, 197, 94, 0.55)",
    flash: "once",
  },
  yellow: {
    title: "YELLOW FLAG",
    subtitle: "HAZARD — NO OVERTAKING IN ZONE",
    color: "#facc15",
    glow: "rgba(250, 204, 21, 0.55)",
    flash: "slow",
  },
  double_yellow: {
    title: "DOUBLE YELLOW",
    subtitle: "SLOW — PREPARE TO STOP",
    color: "#eab308",
    glow: "rgba(234, 179, 8, 0.7)",
    flash: "fast",
  },
  safety_car: {
    title: "SAFETY CAR",
    subtitle: "REDUCE SPEED · NO OVERTAKING",
    color: "#f5c542",
    glow: "rgba(250, 204, 21, 0.72)",
    flash: "slow",
  },
  virtual_safety_car: {
    title: "VIRTUAL SAFETY CAR",
    subtitle: "MAINTAIN DELTA",
    color: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.7)",
    flash: "slow",
  },
  red: {
    title: "RED FLAG",
    subtitle: "SESSION SUSPENDED",
    color: "#ef4444",
    glow: "rgba(239, 68, 68, 0.7)",
    flash: "fast",
  },
  blue: {
    title: "BLUE FLAG",
    subtitle: "FASTER CAR APPROACHING",
    color: "#3b82f6",
    glow: "rgba(59, 130, 246, 0.6)",
    flash: "slow",
  },
  chequered: {
    title: "CHEQUERED FLAG",
    subtitle: "SESSION COMPLETE",
    color: "#e5e7eb",
    glow: "rgba(229, 231, 235, 0.45)",
    flash: "once",
  },
};

export function raceControlFromFlag(flag: RaceControlFlag, sectors?: RaceControlState["sectorFlags"]): RaceControlState {
  const meta = FLAG_META[flag];
  return {
    flag,
    sectorFlags: sectors ?? [flag === "none" ? "green" : flag, flag === "none" ? "green" : flag, flag === "none" ? "green" : flag],
    title: meta.title,
    subtitle: meta.subtitle,
  };
}

/** UDP: 0 none, 1 full SC, 2 VSC, 3 formation lap SC. */
export function flagFromSafetyCar(status: number): RaceControlFlag | null {
  if (status === 1 || status === 3) return "safety_car";
  if (status === 2) return "virtual_safety_car";
  return null;
}

/** UDP vehicle_fia_flags: -1 none, 1 green, 2 blue, 3 yellow, 4 red. */
export function flagFromFia(code: number): RaceControlFlag | null {
  if (code === 1) return "green";
  if (code === 2) return "blue";
  if (code === 3) return "yellow";
  if (code === 4) return "red";
  return null;
}
