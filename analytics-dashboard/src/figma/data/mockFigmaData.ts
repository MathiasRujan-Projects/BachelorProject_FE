import { raceControlFromFlag } from "../raceControl";
import type {
  CarStatus,
  FigmaDashboardState,
  TelemetryChartPoint,
  TelemetryChartSeries,
  TyreCompound,
  TyreStatus,
} from "../types";

function tyre(
  corner: TyreStatus["corner"],
  partId: TyreStatus["partId"],
  wear: number,
  surface: number,
  inner: number,
  psi: number,
  dmg: number,
  compound: TyreCompound = "medium",
): TyreStatus {
  return {
    corner,
    partId,
    compound,
    wearPct: wear,
    surfaceTempC: surface,
    innerTempC: inner,
    pressurePsi: psi,
    damagePct: dmg,
  };
}

function carStatus(): CarStatus {
  return {
    tyres: {
      FL: tyre("FL", "tyreFL", 41, 98, 112, 22.1, 0),
      FR: tyre("FR", "tyreFR", 38, 96, 109, 22.0, 2),
      RL: tyre("RL", "tyreRL", 47, 104, 118, 21.6, 4),
      RR: tyre("RR", "tyreRR", 44, 101, 115, 21.7, 1),
    },
    frontWing: { partId: "frontWing", label: "Front Wing", damagePct: 3 },
    rearWing: { partId: "rearWing", label: "Rear Wing", damagePct: 0 },
  };
}

function wave(i: number, n: number, base: number, amp: number, phase = 0): number {
  return base + Math.sin((i / n) * Math.PI * 6 + phase) * amp;
}

function buildSeries(kind: "current" | "best" | "previous"): TelemetryChartPoint[] {
  const n = 180;
  const length = 5793;
  const offset = kind === "best" ? -4 : kind === "previous" ? 2 : 0;
  const pts: TelemetryChartPoint[] = [];
  for (let i = 0; i < n; i += 1) {
    const t = i / (n - 1);
    const dist = t * length;
    const speed = Math.max(72, wave(i, n, 268 + offset, 78) - (t > 0.72 && t < 0.82 ? 90 : 0));
    pts.push({
      distanceM: Math.round(dist),
      speed: Math.round(speed),
      throttle: Math.max(0, Math.min(100, wave(i, n, 72, 38, 0.4))),
      brake: Math.max(0, Math.min(100, t > 0.18 && t < 0.24 ? 78 : t > 0.7 && t < 0.78 ? 62 : wave(i, n, 8, 10, 2))),
      steering: Math.max(-1, Math.min(1, Math.sin(t * Math.PI * 8) * 0.55)),
      rpm: Math.round(Math.max(6200, wave(i, n, 11200 + offset * 40, 2200))),
    });
  }
  return pts;
}

function chart(): TelemetryChartSeries {
  return {
    current: buildSeries("current"),
    best: buildSeries("best"),
    previous: buildSeries("previous"),
  };
}

/** Simplified Monza-like outline for the demo track map. */
function monzaPath(): { x: number; z: number }[] {
  const pts: { x: number; z: number }[] = [];
  const push = (x: number, z: number) => pts.push({ x, z });
  for (let i = 0; i <= 40; i += 1) push(-80 + i * 6.4, 120);
  push(180, 110);
  push(200, 80);
  push(205, 20);
  push(198, -40);
  push(170, -90);
  push(110, -118);
  for (let i = 0; i <= 24; i += 1) push(100 - i * 9, -122);
  push(-130, -110);
  push(-150, -80);
  push(-158, -20);
  push(-150, 40);
  push(-120, 90);
  push(-80, 118);
  return pts;
}

export const MOCK_FIGMA_STATE: FigmaDashboardState = {
  header: {
    circuit: "Monza",
    countryFlag: "🇮🇹",
    countryName: "Italy",
    sessionType: "RACE",
    currentLap: 24,
    totalLaps: 53,
    ambientC: 26,
    trackC: 34,
    sessionTimeS: 31 * 60 + 26,
    live: false,
  },
  raceControl: raceControlFromFlag("none"),
  leaderboard: [
    { position: 1, driverCode: "VER", driverName: "Verstappen", gapMs: 0, intervalMs: 0, compound: "medium", isPlayer: false },
    { position: 2, driverCode: "NOR", driverName: "Norris", gapMs: 2416, intervalMs: 2416, compound: "medium", isPlayer: false },
    { position: 3, driverCode: "LEC", driverName: "Leclerc", gapMs: 4103, intervalMs: 1687, compound: "hard", isPlayer: false },
    { position: 4, driverCode: "PIA", driverName: "Piastri", gapMs: 6231, intervalMs: 2128, compound: "medium", isPlayer: false },
    { position: 5, driverCode: "RUS", driverName: "Russell", gapMs: 8765, intervalMs: 2534, compound: "hard", isPlayer: false },
    { position: 6, driverCode: "YOU", driverName: "Player", gapMs: 10482, intervalMs: 1717, compound: "medium", isPlayer: true },
    { position: 7, driverCode: "SAI", driverName: "Sainz", gapMs: 12091, intervalMs: 1609, compound: "hard", isPlayer: false },
    { position: 8, driverCode: "HAM", driverName: "Hamilton", gapMs: 14220, intervalMs: 2129, compound: "medium", isPlayer: false },
    { position: 9, driverCode: "ALO", driverName: "Alonso", gapMs: 16840, intervalMs: 2620, compound: "hard", isPlayer: false },
    { position: 10, driverCode: "GAS", driverName: "Gasly", gapMs: 19102, intervalMs: 2262, compound: "medium", isPlayer: false },
  ],
  carStatus: carStatus(),
  lapTiming: {
    currentLapMs: 92416,
    lastLapMs: 91892,
    bestLapMs: 81998,
    deltaMs: 418,
  },
  position: {
    position: 6,
    positionChange: 2,
    gapAheadMs: 1717,
    gapBehindMs: 1609,
    aheadLabel: "Gap to P5",
    behindLabel: "Gap to P7",
  },
  telemetry: {
    speedKph: 214,
    gear: 5,
    rpm: 11234,
    throttlePct: 28,
    brakePct: 0,
    drsOpen: false,
    ersDeployPct: 42,
    fuelRemainingKg: 18.6,
  },
  strategy: {
    currentCompound: "medium",
    averageWearPct: 42,
    tyreAgeLaps: 16,
    estimatedLifeLaps: 12,
    nextCompound: "hard",
    pitWindowFrom: 32,
    pitWindowTo: 36,
  },
  stints: [
    { compound: "soft", lapFrom: 1, lapTo: 8 },
    { compound: "medium", lapFrom: 9, lapTo: 23 },
    { compound: "medium", lapFrom: 24, lapTo: "current" },
  ],
  recommendation: {
    kind: "normal",
    title: "NORMAL RACING",
    lines: ["Push now.", "Driver ahead degrading tyres.", "Pit window in 3 laps."],
  },
  events: [
    { lap: 24, label: "SAFETY CAR DEPLOYED", kind: "sc" },
    { lap: 22, label: "Driver off track", kind: "off" },
    { lap: 18, label: "5s penalty — Track limits", kind: "penalty" },
    { lap: 12, label: "Driver retired", kind: "retire" },
    { lap: 1, label: "Race start", kind: "start" },
  ],
  lastLaps: [
    { lap: 24, lapTimeMs: 0, s1Ms: 26512, s2Ms: 28301, s3Ms: 0, compound: "medium", personalBest: false, invalid: false, pit: false, sc: false },
    { lap: 23, lapTimeMs: 91892, s1Ms: 26480, s2Ms: 28110, s3Ms: 37302, compound: "medium", personalBest: false, invalid: false, pit: false, sc: false },
    { lap: 22, lapTimeMs: 93210, s1Ms: 27102, s2Ms: 28840, s3Ms: 37268, compound: "medium", personalBest: false, invalid: true, pit: false, sc: false },
    { lap: 21, lapTimeMs: 81998, s1Ms: 26421, s2Ms: 28118, s3Ms: 27459, compound: "medium", personalBest: true, invalid: false, pit: false, sc: false },
    { lap: 20, lapTimeMs: 92640, s1Ms: 26610, s2Ms: 28420, s3Ms: 37610, compound: "medium", personalBest: false, invalid: false, pit: false, sc: false },
    { lap: 8, lapTimeMs: 104220, s1Ms: 27010, s2Ms: 29040, s3Ms: 48170, compound: "soft", personalBest: false, invalid: false, pit: true, sc: false },
  ],
  sectors: [
    { currentMs: 26512, bestMs: 26421, deltaMs: 91 },
    { currentMs: 28301, bestMs: 28118, deltaMs: 183 },
    { currentMs: 27603, bestMs: 27459, deltaMs: 144 },
  ],
  fuelErs: {
    fuelKg: 18.6,
    fuelPct: 17,
    estimatedLaps: 29.4,
    estimatedFinishKg: 1.2,
    fuelDeltaKg: -0.18,
    ersBatteryPct: 42,
    ersMode: "Medium",
    harvestedJ: 240000,
    deployedJ: 180000,
  },
  trackMap: {
    name: "Monza",
    lengthM: 5793,
    path: monzaPath(),
    player: { x: 40, z: 120 },
    nearby: [
      { x: 18, z: 120, isPlayer: false },
      { x: 40, z: 120, isPlayer: true },
      { x: 70, z: 118, isPlayer: false },
    ],
    scActive: false,
    vscActive: false,
  },
  chart: chart(),
  origins: {
    header: "demo",
    leaderboard: "demo",
    carStatus: "demo",
    telemetry: "demo",
    timing: "demo",
    strategy: "demo",
    chart: "demo",
    trackMap: "demo",
    fuelErs: "demo",
    recommendation: "demo",
    events: "demo",
    lastLaps: "demo",
    raceControl: "demo",
  },
};

