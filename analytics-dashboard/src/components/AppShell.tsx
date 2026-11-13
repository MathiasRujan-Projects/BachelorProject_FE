import type { ReactNode } from "react";
import f1Logo from "../../../assets/logos/f1.svg";
import { AreaNav, ViewNav, areaOf, type AnalyticsView } from "./ViewNav";

export interface StripItem {
  k: string;
  v: ReactNode;
  mono?: boolean;
}

export function AppShell({
  view,
  subtitle,
  strip = [],
  controls,
  children,
}: {
  view: AnalyticsView;
  subtitle: string;
  strip?: StripItem[];
  controls?: ReactNode;
  children: ReactNode;
}) {
  const mask = `url("${f1Logo}") no-repeat left center / contain`;
  const area = areaOf(view);
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-f1" role="img" aria-label="F1" style={{ WebkitMask: mask, mask }} />
          <div className="brand-sep" />
          <div className="brand-text">
            <strong>Personal Track Engineer</strong>
            <span>{subtitle}</span>
          </div>
        </div>

        <div className="session-strip">
          {strip.map((s) => (
            <div className="ss-item" key={s.k}>
              <span className="ss-k">{s.k}</span>
              <span className={`ss-v${s.mono ? " mono" : ""}`}>{s.v}</span>
            </div>
          ))}
        </div>

        <div className="top-right">
          <AreaNav current={area} />
        </div>
      </header>

      {area === "analytics" ? (
        <div className="sub-nav">
          <ViewNav current={view} />
        </div>
      ) : null}
      {controls ? <div className="control-bar">{controls}</div> : null}
      <main className="page">{children}</main>
    </div>
  );
}
