import { lazy, Suspense, useEffect, useState } from "react";
import { AnalyticsDashboard } from "./components/AnalyticsDashboard";
import { MlReadinessPage } from "./components/MlReadinessPage";
import { SessionsPage } from "./components/SessionsPage";
import type { AnalyticsView } from "./components/ViewNav";

const FigmaPage = lazy(() => import("./figma/FigmaPage").then((m) => ({ default: m.FigmaPage })));

function viewFromHash(): AnalyticsView {
  const raw = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (raw === "ml") return "ml";
  if (raw === "sessions") return "sessions";
  if (raw === "figma" || raw.startsWith("figma-")) return "figma";
  return "charts";
}

export default function App() {
  const [view, setView] = useState<AnalyticsView>(viewFromHash);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (view === "ml") return <MlReadinessPage />;
  if (view === "sessions") return <SessionsPage />;
  if (view === "figma") {
    return (
      <Suspense fallback={<div className="loading-banner">Loading Figma Page…</div>}>
        <FigmaPage />
      </Suspense>
    );
  }
  return <AnalyticsDashboard />;
}
