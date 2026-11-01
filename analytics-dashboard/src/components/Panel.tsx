import type { ReactNode } from "react";

export function Panel({
  title,
  tag,
  hint,
  className,
  children,
}: {
  title: string;
  tag?: ReactNode;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`panel${className ? ` ${className}` : ""}`}>
      <div className="panel-h">
        <h2>{title}</h2>
        {tag}
      </div>
      {hint ? <p className="panel-hint">{hint}</p> : null}
      {children}
    </section>
  );
}

export function SectionHead({ id, title, sub }: { id?: string; title: string; sub?: ReactNode }) {
  return (
    <div className="sec-head" id={id}>
      <h2>{title}</h2>
      {sub ? <p>{sub}</p> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  tone,
  mono = true,
}: {
  label: string;
  value: ReactNode;
  tone?: "best" | "good" | "warn" | "bad";
  mono?: boolean;
}) {
  return (
    <div className="stat">
      <span className="stat-k">{label}</span>
      <b className={`stat-v${mono ? " mono" : ""}${tone ? ` stat-v--${tone}` : ""}`}>{value}</b>
    </div>
  );
}
