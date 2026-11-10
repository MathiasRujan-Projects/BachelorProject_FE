export type AnalyticsView = "charts" | "ml" | "sessions" | "profile";

const VIEWS: { id: AnalyticsView; label: string; href: string }[] = [
  { id: "charts", label: "Charts", href: "#charts" },
  { id: "ml", label: "ML readiness", href: "#ml" },
  { id: "sessions", label: "Sessions", href: "#sessions" },
  { id: "profile", label: "Profile", href: "#profile" },
];

export function ViewNav({ current }: { current: AnalyticsView }) {
  return (
    <nav className="view-switch" aria-label="Analytics views">
      {VIEWS.map((v) => (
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
