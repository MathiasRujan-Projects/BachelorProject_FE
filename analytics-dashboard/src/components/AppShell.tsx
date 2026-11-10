import type { ReactNode } from "react";
import f1Logo from "../../../assets/logos/f1.svg";
import { ViewNav, type AnalyticsView } from "./ViewNav";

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
          <ViewNav current={view} />
          <nav className="top-nav" aria-label="Other pages">
            <a href="../simulated_final/">Live</a>
            <a href="../index.html">Classic</a>
          </nav>
        </div>
      </header>

      {controls ? <div className="control-bar">{controls}</div> : null}
      <main className="page">{children}</main>
    </div>
  );
}
