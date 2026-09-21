import { formatSessionClock } from "../format";
import type { HeaderState } from "../types";

export function FigmaHeader({ header }: { header: HeaderState }) {
  return (
    <header className="figma-header">
      <div className="figma-header__brand">
        <p className="figma-header__title">Personal Track Engineer</p>
        <p className="figma-header__sub">Sim Racing. Real Insights.</p>
      </div>
      <div className="figma-header__meta">
        <div className="figma-header__circuit">
          <span className="figma-header__flag" title={header.countryName}>
            {header.countryFlag}
          </span>
          <strong>{header.circuit}</strong>
        </div>
        <span className="figma-chip">{header.sessionType}</span>
        <span className="figma-chip">
          LAP {header.currentLap} / {header.totalLaps || "—"}
        </span>
        <span className="figma-chip">{header.ambientC}°C</span>
        <span className="figma-chip">TRACK {header.trackC}°C</span>
        <span className="figma-chip figma-chip--mono">{formatSessionClock(header.sessionTimeS)}</span>
        <span className={`figma-live ${header.live ? "is-live" : "is-demo"}`}>
          <i />
          {header.live ? "LIVE DATA" : "DEMO DATA"}
        </span>
      </div>
    </header>
  );
}
