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

/** F1 modern visual slicks. 7/8 are inter/wet and only trusted when actual agrees. */
const VISUAL_SLICK: Record<number, TyreCompound> = {
  16: "soft",
  17: "medium",
  18: "hard",
};

function finiteCompoundId(value: unknown): number | null {
  const id = Number(value);
  if (!Number.isFinite(id) || id <= 0) return null;
  return id;
}

function isModernSlickActual(actual: number | null): actual is number {
  return actual != null && actual >= 16 && actual <= 22;
}

/** Actual → slick colour, learned from cars whose visual id is 16/17/18. */
export function slickVisualByActual(
  rows: Array<{ tyre_compound_visual?: unknown; tyre_compound_actual?: unknown }>,
): Map<number, TyreCompound> {
  const learned = new Map<number, TyreCompound>();
  for (const row of rows) {
    const visual = finiteCompoundId(row.tyre_compound_visual);
    const actual = finiteCompoundId(row.tyre_compound_actual);
    const slick = visual != null ? VISUAL_SLICK[visual] : undefined;
    if (slick && isModernSlickActual(actual)) learned.set(actual, slick);
  }
  return learned;
}

/**
 * Visual 16/17/18 win. Wet (8) and inter (7) are shown only when actual is
 * missing or matches. A slick actual (16–22) never becomes full wet; the
 * colour comes from another car on the same actual, otherwise the fallback.
 */
export function resolveTyreCompound(
  visualId: unknown,
  actualId?: unknown,
  fallback: TyreCompound = "medium",
  actualToVisual?: ReadonlyMap<number, TyreCompound>,
): TyreCompound {
  const visual = finiteCompoundId(visualId);
  const actual = finiteCompoundId(actualId);

  if (visual != null && VISUAL_SLICK[visual]) return VISUAL_SLICK[visual];
  if (visual === 7 && (actual == null || actual === 7)) return "intermediate";
  if (visual === 8 && (actual == null || actual === 8)) return "wet";

  if (isModernSlickActual(actual)) return actualToVisual?.get(actual) ?? fallback;

  if (actual === 7) return "intermediate";
  if (actual === 8) return "wet";

  if (visual === 11 || visual === 12) return "soft";
  if (visual === 13) return "medium";
  if (visual === 14) return "hard";
  return fallback;
}
