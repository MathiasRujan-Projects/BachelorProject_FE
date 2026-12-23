export type AnalyticsView = "charts" | "ml" | "sessions" | "profile" | "strategy";
export type AppArea = "race" | "strategy" | "analytics" | "driver";

/** The same four areas, in the same order, as the nav in simulated_final/index.html. */
const AREAS: { id: AppArea; label: string; href: string }[] = [
  { id: "race", label: "Race Center", href: "../simulated_final/" },
  { id: "strategy", label: "Strategy Lab", href: "#strategy" },
  { id: "analytics", label: "Analytics", href: "#charts" },
  { id: "driver", label: "Driver & Settings", href: "#profile" },
];

const ANALYTICS_VIEWS: { id: AnalyticsView; label: string; href: string }[] = [
  { id: "charts", label: "Charts", href: "#charts" },
  { id: "sessions", label: "Sessions", href: "#sessions" },
  { id: "ml", label: "ML readiness", href: "#ml" },
];

export function areaOf(view: AnalyticsView): AppArea {
  if (view === "strategy") return "strategy";
  if (view === "profile") return "driver";
  return "analytics";
}

export function AreaNav({ current }: { current: AppArea }) {
  return (
    <nav className="app-nav" aria-label="Application areas">
      {AREAS.map((a) => (
        <a
          key={a.id}
          className={`app-nav__link${current === a.id ? " on" : ""}`}
          href={a.href}
          aria-current={current === a.id ? "page" : undefined}
        >
          {a.label}
        </a>
      ))}
    </nav>
  );
}

export function ViewNav({ current }: { current: AnalyticsView }) {
  return (
    <nav className="view-switch" aria-label="Analytics views">
      {ANALYTICS_VIEWS.map((v) => (
        <a
          key={v.id}
          className={`view-btn${current === v.id ? " on" : ""}`}
          href={v.href}
          aria-current={current === v.id ? "page" : undefined}
        >
          <span className="dot" />
          {v.label}
        </a>
      ))}
    </nav>
  );
}
