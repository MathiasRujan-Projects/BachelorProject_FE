import type { TyreCompound } from "./types";
import hardImg from "../../../Tyres_type/Hard.png";
import mediumImg from "../../../Tyres_type/Medium.png";
import softImg from "../../../Tyres_type/Soft.png";
import intermediateImg from "../../../Tyres_type/Intermediate.png";
import wetImg from "../../../Tyres_type/Wet.png";

export const TYRE_IMAGES: Record<TyreCompound, string> = {
  hard: hardImg,
  medium: mediumImg,
  soft: softImg,
  intermediate: intermediateImg,
  wet: wetImg,
};

export const TYRE_LABELS: Record<TyreCompound, string> = {
  hard: "Hard",
  medium: "Medium",
  soft: "Soft",
  intermediate: "Inter",
  wet: "Wet",
};

export const TYRE_COLORS: Record<TyreCompound, string> = {
  hard: "#f3f4f6",
  medium: "#f5c542",
  soft: "#ef4444",
  intermediate: "#22c55e",
  wet: "#3b82f6",
};

/** F1 UDP visual compound ids used by the live dashboard. */
const VISUAL_COMPOUND: Record<number, TyreCompound> = {
  7: "intermediate",
  8: "wet",
  11: "soft",
  12: "soft",
  13: "medium",
  14: "hard",
  15: "wet",
  16: "soft",
  17: "medium",
  18: "hard",
};

const ACTUAL_COMPOUND: Record<number, TyreCompound> = {
  9: "medium",
  10: "wet",
  16: "soft",
  17: "soft",
  18: "medium",
  19: "hard",
  20: "hard",
  21: "hard",
  22: "soft",
};

export function resolveTyreCompound(compoundId: unknown, fallback: TyreCompound = "medium"): TyreCompound {
  const c = Number(compoundId);
  if (!Number.isFinite(c) || c <= 0) return fallback;
  return VISUAL_COMPOUND[c] ?? ACTUAL_COMPOUND[c] ?? fallback;
}
