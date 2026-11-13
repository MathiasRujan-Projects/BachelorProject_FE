import type { ReactNode } from "react";
import { StrategySequence, type SequenceStint } from "./StrategySequence";

export type PanelDelta =
  | { kind: "baseline" }
  | { kind: "pending" }
  | { kind: "none"; detail?: string }
  | { kind: "result"; verdict: string; deltaMs: number };

export function deltaWording(verdict: string, deltaMs: number): { text: string; tone: string } {
  const value = `${Math.abs(deltaMs / 1000).toFixed(3)} s`;
  if (verdict === "faster") return { text: `Faster by ${value}`, tone: "faster" };
  if (verdict === "slower") return { text: `Slower by ${value}`, tone: "slower" };
  if (verdict === "same" || verdict === "effectively_tied") return { text: "Effectively tied", tone: "tied" };
  return { text: "Unavailable", tone: "none" };
}

function Delta({ delta }: { delta: PanelDelta }) {
  if (delta.kind === "baseline") {
    return (
      <div className="cmp-delta is-baseline">
        <strong>Baseline</strong>
        <small>Reference for every comparison</small>
      </div>
    );
  }
  if (delta.kind === "pending") {
    return (
      <div className="cmp-delta is-wait" aria-live="polite">
        <strong>Recalculating</strong>
        <small>Pricing this plan on the same basis</small>
      </div>
    );
  }
  if (delta.kind === "none") {
    return (
      <div className="cmp-delta is-none">
        <strong>Unavailable</strong>
        <small>{delta.detail || "Not compared yet"}</small>
      </div>
    );
  }
  const { text, tone } = deltaWording(delta.verdict, delta.deltaMs);
  const detail =
    delta.verdict === "same"
      ? "Same predicted cost as optimized"
      : delta.verdict === "effectively_tied"
        ? `${delta.deltaMs > 0 ? "+" : delta.deltaMs < 0 ? "−" : ""}${Math.abs(delta.deltaMs / 1000).toFixed(3)} s, inside the model's tie band`
        : "Predicted strategy cost vs optimized";
  return (
    <div className={`cmp-delta is-${tone}`} aria-live="polite">
      <strong>{text}</strong>
      <small>{detail}</small>
    </div>
  );
}

export function ComparisonPanel({
  tone,
  head,
  stints,
  total,
  delta,
  empty,
  children,
}: {
  tone: "ref" | "custom" | "game";
  head: ReactNode;
  stints: SequenceStint[];
  total: number;
  delta?: PanelDelta;
  empty?: ReactNode;
  children?: ReactNode;
}) {
  const stops = Math.max(0, stints.length - 1);
  const pits = stints.slice(0, -1).map((stint) => stint.end);
  return (
    <article className={`cmp cmp--${tone}`}>
      <header className="cmp-head">
        <div className="cmp-title">
          {head}
          {stints.length ? (
            <p className="cmp-meta">
              <b>{stops === 0 ? "No stop" : `${stops} ${stops === 1 ? "stop" : "stops"}`}</b>
              <span>{pits.length ? `Pit laps ${pits.join(" / ")}` : "Start to flag"}</span>
            </p>
          ) : null}
        </div>
        {delta ? <Delta delta={delta} /> : null}
      </header>
      {stints.length ? <StrategySequence stints={stints} total={total} /> : null}
      {stints.length ? children : empty}
    </article>
  );
}
