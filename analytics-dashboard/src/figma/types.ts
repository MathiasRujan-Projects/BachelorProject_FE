export type TyreCompound = "soft" | "medium" | "hard" | "intermediate" | "wet";

export type CarPartId =
  | "tyreFL"
  | "tyreFR"
  | "tyreRL"
  | "tyreRR"
  | "frontWing"
  | "rearWing";

export type ConditionLevel = "normal" | "warning" | "alert" | "critical";

export type RaceControlFlag =
  | "none"
  | "green"
  | "yellow"
  | "double_yellow"
  | "safety_car"
  | "virtual_safety_car"
  | "red"
  | "blue"
  | "chequered";

export type DataOrigin = "live" | "demo";

export interface DriverStanding {
  position: number;
  driverCode: string;
  driverName: string;
  gapMs: number | null;
  intervalMs: number | null;
  compound: TyreCompound;
  isPlayer: boolean;
}

export interface TyreStatus {
  corner: "FL" | "FR" | "RL" | "RR";
  partId: CarPartId;
  compound: TyreCompound;
  wearPct: number;
  surfaceTempC: number;
  innerTempC: number | null;
  pressurePsi: number;
  damagePct: number;
}

export interface WingStatus {
  partId: "frontWing" | "rearWing";
  label: string;
  damagePct: number;
}

export interface CarStatus {
  tyres: Record<"FL" | "FR" | "RL" | "RR", TyreStatus>;
  frontWing: WingStatus;
  rearWing: WingStatus;
}

export interface RaceControlState {
  flag: RaceControlFlag;
  sectorFlags: [RaceControlFlag, RaceControlFlag, RaceControlFlag];
  title: string;
  subtitle: string | null;
}

export interface LapTiming {
  currentLapMs: number;
  lastLapMs: number;
  bestLapMs: number;
  deltaMs: number;
}

export interface PositionState {
  position: number;
  positionChange: number;
  gapAheadMs: number | null;
  gapBehindMs: number | null;
  aheadLabel: string;
  behindLabel: string;
}

export interface TelemetrySnapshot {
  speedKph: number;
  gear: number;
  rpm: number;
  throttlePct: number;
  brakePct: number;
  drsOpen: boolean;
  ersDeployPct: number;
  fuelRemainingKg: number;
}

export interface StrategyState {
  currentCompound: TyreCompound;
  averageWearPct: number;
  tyreAgeLaps: number;
  estimatedLifeLaps: number;
  nextCompound: TyreCompound;
  pitWindowFrom: number;
  pitWindowTo: number;
}

export interface Stint {
  compound: TyreCompound;
  lapFrom: number;
  lapTo: number | "current";
}

export interface EngineerRecommendation {
  kind: "safety_car" | "normal" | "tyre_warning" | "damage" | "strategy";
  title: string;
  lines: string[];
}

export interface SessionEvent {
  lap: number;
  label: string;
  kind: "sc" | "vsc" | "off" | "penalty" | "retire" | "start" | "flag" | "pit";
}

export interface LastLapRow {
  lap: number;
  lapTimeMs: number;
  s1Ms: number;
  s2Ms: number;
  s3Ms: number;
  compound: TyreCompound;
  personalBest: boolean;
  invalid: boolean;
  pit: boolean;
  sc: boolean;
}

export interface SectorTiming {
  currentMs: number;
  bestMs: number;
  deltaMs: number;
}

export interface FuelErsState {
  fuelKg: number;
  fuelPct: number;
  estimatedLaps: number;
  estimatedFinishKg: number | null;
  fuelDeltaKg: number | null;
  ersBatteryPct: number;
  ersMode: string;
  harvestedJ: number | null;
  deployedJ: number | null;
}

export interface HeaderState {
  circuit: string;
  countryFlag: string;
  countryName: string;
  sessionType: string;
  currentLap: number;
  totalLaps: number;
  ambientC: number;
  trackC: number;
  sessionTimeS: number;
  live: boolean;
}

export interface TrackMapState {
  name: string;
  lengthM: number;
  path: { x: number; z: number }[];
  player: { x: number; z: number } | null;
  nearby: { x: number; z: number; isPlayer: boolean }[];
  scActive: boolean;
  vscActive: boolean;
}

export interface TelemetryChartPoint {
  distanceM: number;
  speed?: number;
  throttle?: number;
  brake?: number;
  steering?: number;
  rpm?: number;
}

export interface TelemetryChartSeries {
  current: TelemetryChartPoint[];
  best: TelemetryChartPoint[];
  previous: TelemetryChartPoint[];
}

export interface FieldOrigins {
  header: DataOrigin;
  leaderboard: DataOrigin;
  carStatus: DataOrigin;
  telemetry: DataOrigin;
  timing: DataOrigin;
  strategy: DataOrigin;
  chart: DataOrigin;
  trackMap: DataOrigin;
  fuelErs: DataOrigin;
  recommendation: DataOrigin;
  events: DataOrigin;
  lastLaps: DataOrigin;
  raceControl: DataOrigin;
}

export interface FigmaDashboardState {
  header: HeaderState;
  raceControl: RaceControlState;
  leaderboard: DriverStanding[];
  carStatus: CarStatus;
  lapTiming: LapTiming;
  position: PositionState;
  telemetry: TelemetrySnapshot;
  strategy: StrategyState;
  stints: Stint[];
  recommendation: EngineerRecommendation;
  events: SessionEvent[];
  lastLaps: LastLapRow[];
  sectors: [SectorTiming, SectorTiming, SectorTiming];
  fuelErs: FuelErsState;
  trackMap: TrackMapState;
  chart: TelemetryChartSeries;
  origins: FieldOrigins;
}
