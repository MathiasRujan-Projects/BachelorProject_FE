import type { CSSProperties } from "react";
import hardPng from "../../../../Tyres_type/Hard.png";
import interPng from "../../../../Tyres_type/Intermediate.png";
import mediumPng from "../../../../Tyres_type/Medium.png";
import softPng from "../../../../Tyres_type/Soft.png";
import wetPng from "../../../../Tyres_type/Wet.png";

export type TyreRole = "Soft" | "Medium" | "Hard" | "Intermediate" | "Wet";

/** Same colours as the live page (car3d.js COMPOUND_HEX). */
export const ROLE_COLOR: Record<TyreRole, string> = {
  Soft: "#e10600",
  Medium: "#ffd200",
  Hard: "#f4f5f7",
  Intermediate: "#2db84c",
  Wet: "#0090d4",
};

const ROLE_IMG: Record<TyreRole, string> = {
  Soft: softPng,
  Medium: mediumPng,
  Hard: hardPng,
  Intermediate: interPng,
  Wet: wetPng,
};

export const NEUTRAL = "#8c95a8";

export type SequenceStint = {
  code: number;
  /** Soft / Medium / Hard for this allocation. Null when the session does not say. */
  role: TyreRole | null;
  name: string;
  start: number;
  end: number;
};

export function roleColor(role: TyreRole | null) {
  return role ? ROLE_COLOR[role] : NEUTRAL;
}

/** A stop on lap P means the stint ends on P and the next tyre starts on P + 1. */
export function stintsOf(
  start: number,
  stops: Array<{ lap: number; compound: number }>,
  total: number,
  describe: (code: number) => { role: TyreRole | null; name: string },
): SequenceStint[] {
  if (!total || total < 1) return [];
  const ordered = stops.filter((stop) => Number.isFinite(stop.lap)).slice().sort((a, b) => a.lap - b.lap);
  const bounds = [0, ...ordered.map((stop) => stop.lap), total];
  const codes = [start, ...ordered.map((stop) => stop.compound)];
  return codes.map((code, index) => ({ code, ...describe(code), start: bounds[index] + 1, end: bounds[index + 1] }));
}

export function StrategySequence({ stints, total, compact = false }: { stints: SequenceStint[]; total: number; compact?: boolean }) {
  if (!stints.length) return null;
  return (
    <ol className={`seq${compact ? " seq--compact" : ""}`} aria-label={`${stints.length - 1} stop strategy`}>
      {stints.map((stint, index) => {
        const laps = Math.max(0, stint.end - stint.start + 1);
        const style = { flexGrow: Math.max(laps, 1), "--c": roleColor(stint.role) } as CSSProperties;
        return (
          <li key={index} className="seq-stint" style={style}>
            <span className="seq-node">
              <small className={index ? "seq-box" : "seq-start"}>{index ? `PIT L${stints[index - 1].end}` : "START"}</small>
              <span className="seq-tyre">
                {stint.role ? <img src={ROLE_IMG[stint.role]} alt={`${stint.role} ${stint.name}`} /> : <i title="Tyre family unknown for this session">{stint.name}</i>}
              </span>
              <b>{stint.role ? `${stint.role} · ${stint.name}` : stint.name}</b>
            </span>
            <span className={`seq-line${stint.role ? "" : " is-neutral"}`}>
              <em>{laps} {laps === 1 ? "lap" : "laps"}</em>
              <i />
              {compact ? null : <small>L{stint.start}–L{stint.end}</small>}
            </span>
          </li>
        );
      })}
      <li className="seq-flag" aria-label={`Finish lap ${total}`}>
        <span />
        <small>L{total}</small>
      </li>
    </ol>
  );
}
