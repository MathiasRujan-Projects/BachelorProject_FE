import { FLAG_META } from "../raceControl";
import type { RaceControlState } from "../types";

export function RaceControlOverlay({ state }: { state: RaceControlState }) {
  const meta = FLAG_META[state.flag];
  if (state.flag === "none") return null;
  return (
    <div
      className={`figma-rc-overlay figma-rc-overlay--${state.flag} figma-rc-overlay--${meta.flash}`}
      style={{ ["--rc-color" as string]: meta.color, ["--rc-glow" as string]: meta.glow }}
      aria-hidden="true"
    />
  );
}

export function RaceControlBanner({ state }: { state: RaceControlState }) {
  const meta = FLAG_META[state.flag];
  if (state.flag === "none" || !meta.title) return null;
  return (
    <div className={`figma-rc-banner figma-rc-banner--${state.flag}`} role="status">
      <strong>{state.title || meta.title}</strong>
      <span>{state.subtitle || meta.subtitle}</span>
    </div>
  );
}
