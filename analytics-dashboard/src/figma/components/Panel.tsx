import type { ReactNode } from "react";
import type { DataOrigin } from "../types";

export function Panel({
  title,
  origin,
  className = "",
  children,
}: {
  title: string;
  origin?: DataOrigin;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`figma-panel ${className}`.trim()}>
      <header className="figma-panel__head">
        <h2>{title}</h2>
        {origin === "demo" ? <span className="figma-demo-tag">DEMO</span> : null}
      </header>
      <div className="figma-panel__body">{children}</div>
    </section>
  );
}
