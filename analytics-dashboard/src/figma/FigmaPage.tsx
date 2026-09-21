import { useState } from "react";
import type { CarPartId, RaceControlFlag } from "./types";
import { useFigmaDashboard } from "./hooks/useFigmaDashboard";
import { FigmaNav } from "./components/FigmaNav";
import { FigmaHeader } from "./components/FigmaHeader";
import { RaceControlBanner, RaceControlOverlay } from "./components/RaceControlOverlay";
import { Leaderboard } from "./components/Leaderboard";
import { LapTimingPanel } from "./components/LapTimingPanel";
import { PositionPanel } from "./components/PositionPanel";
import { CarStatus3D } from "./components/CarStatus3D";
import { CarPartTelemetry } from "./components/CarPartTelemetry";
import { TyreStrategy } from "./components/TyreStrategy";
import { StintHistory } from "./components/StintHistory";
import { LiveTelemetry } from "./components/LiveTelemetry";
import { TelemetryChart } from "./components/TelemetryChart";
import { TrackMapPanel } from "./components/TrackMapPanel";
import { SectorTimes } from "./components/SectorTimes";
import { LastLaps } from "./components/LastLaps";
import { FuelERS } from "./components/FuelERS";
import { EngineerRecommendationPanel } from "./components/EngineerRecommendation";
import { SessionEvents } from "./components/SessionEvents";
import "./figma.css";

export function FigmaPage() {
  const [flagOverride, setFlagOverride] = useState<RaceControlFlag | null>(null);
  const [selectedPart, setSelectedPart] = useState<CarPartId | null>("tyreFL");
  const { state } = useFigmaDashboard(flagOverride);
  const o = state.origins;

  return (
    <div className="figma-root">
      <RaceControlOverlay state={state.raceControl} />
      <FigmaNav flagOverride={flagOverride} onFlagOverride={setFlagOverride} />
      <div className="figma-stage">
        <FigmaHeader header={state.header} />
        <RaceControlBanner state={state.raceControl} />
        <div className="figma-grid">
          <div className="figma-col figma-col--left">
            <div className="figma-poslap">
              <PositionPanel position={state.position} demo={o.timing === "demo"} />
              <LapTimingPanel timing={state.lapTiming} demo={o.timing === "demo"} />
            </div>
            <Leaderboard rows={state.leaderboard} demo={o.leaderboard === "demo"} />
            <TrackMapPanel map={state.trackMap} raceControl={state.raceControl} demo={o.trackMap === "demo"} />
          </div>

          <div className="figma-col figma-col--center">
            <section className="figma-panel figma-car-panel">
              <header className="figma-panel__head">
                <h2>Car status</h2>
                {o.carStatus === "demo" ? <span className="figma-demo-tag">DEMO</span> : null}
              </header>
              <CarPartTelemetry
                car={state.carStatus}
                selected={selectedPart}
                onSelect={setSelectedPart}
                stage={<CarStatus3D car={state.carStatus} selected={selectedPart} onSelect={setSelectedPart} />}
              />
            </section>
          </div>

          <div className="figma-col figma-col--right">
            <EngineerRecommendationPanel rec={state.recommendation} demo={o.recommendation === "demo"} />
            <TyreStrategy strategy={state.strategy} demo={o.strategy === "demo"} />
            <StintHistory stints={state.stints} demo={o.strategy === "demo"} />
            <LiveTelemetry snap={state.telemetry} demo={o.telemetry === "demo"} />
            <FuelERS fuel={state.fuelErs} demo={o.fuelErs === "demo"} />
            <SessionEvents events={state.events} demo={o.events === "demo"} />
          </div>

          <div className="figma-col figma-col--analytics">
            <TelemetryChart series={state.chart} demo={o.chart === "demo"} />
            <SectorTimes sectors={state.sectors} demo={o.lastLaps === "demo"} />
            <LastLaps rows={state.lastLaps} demo={o.lastLaps === "demo"} />
          </div>
        </div>
      </div>
    </div>
  );
}
