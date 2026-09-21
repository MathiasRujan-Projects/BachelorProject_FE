import type { RaceControlFlag } from "../types";

const FLAGS: { id: RaceControlFlag; label: string }[] = [
  { id: "none", label: "No flag" },
  { id: "green", label: "Green" },
  { id: "yellow", label: "Yellow" },
  { id: "double_yellow", label: "Double yellow" },
  { id: "safety_car", label: "Safety car" },
  { id: "virtual_safety_car", label: "VSC" },
  { id: "red", label: "Red" },
  { id: "blue", label: "Blue" },
  { id: "chequered", label: "Chequered" },
];

export function FigmaNav({
  flagOverride,
  onFlagOverride,
}: {
  flagOverride: RaceControlFlag | null;
  onFlagOverride: (flag: RaceControlFlag | null) => void;
}) {
  return (
    <aside className="figma-nav">
      <div className="figma-nav__brand">
        <span>PTE</span>
      </div>
      <nav className="figma-nav__items" aria-label="Dashboard">
        <a href="/">Live</a>
        <a href="#charts">Telemetry</a>
        <a href="#charts">Strategy</a>
        <a href="#ml">Analysis</a>
        <a href="#sessions">Sessions</a>
        <a href="#figma-settings">Settings</a>
        <a className="is-active" href="#figma">
          Figma Page
        </a>
      </nav>
      <div className="figma-nav__demo" id="figma-settings">
        <p>Flags</p>
        <select
          value={flagOverride ?? ""}
          onChange={(e) => onFlagOverride(e.target.value ? (e.target.value as RaceControlFlag) : null)}
        >
          <option value="">Live / default</option>
          {FLAGS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
    </aside>
  );
}
