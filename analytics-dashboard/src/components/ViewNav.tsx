export type AnalyticsView = "charts" | "ml" | "sessions" | "figma";

export function ViewNav({ current }: { current: AnalyticsView }) {
  return (
    <nav className="view-nav" aria-label="Analytics views">
      <a className={current === "charts" ? "active" : ""} href="#charts">
        Charts
      </a>
      <a className={current === "ml" ? "active" : ""} href="#ml">
        ML readiness
      </a>
      <a className={current === "sessions" ? "active" : ""} href="#sessions">
        Sessions
      </a>
      <a className={current === "figma" ? "active" : ""} href="#figma">
        Figma Page
      </a>
    </nav>
  );
}
