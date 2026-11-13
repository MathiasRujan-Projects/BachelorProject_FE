import { useEffect, useState } from "react";
import { AnalyticsDashboard } from "./components/AnalyticsDashboard";
import { MlReadinessPage } from "./components/MlReadinessPage";
import { PreRaceStrategyPage } from "./components/PreRaceStrategyPage";
import { ProfilePage } from "./components/ProfilePage";
import { SessionsPage } from "./components/SessionsPage";
import type { AnalyticsView } from "./components/ViewNav";

function viewFromHash(): AnalyticsView {
  const raw = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (raw === "ml") return "ml";
  if (raw === "sessions") return "sessions";
  if (raw === "profile") return "profile";
  if (raw === "strategy") return "strategy";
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
  if (view === "profile") return <ProfilePage />;
  if (view === "strategy") return <PreRaceStrategyPage />;
  return <AnalyticsDashboard />;
}
