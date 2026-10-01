import { resolveTyreCompound, slickVisualByActual } from "../compounds";
import { MOCK_FIGMA_STATE } from "./mockFigmaData";
import { flagFromFia, flagFromSafetyCar, raceControlFromFlag } from "../raceControl";
import type {
  CarPartId,
  DriverStanding,
  FigmaDashboardState,
  RaceControlFlag,
  TelemetryChartPoint,
  TyreCompound,
} from "../types";

const ERS_MODE = ["None", "Medium", "Hotlap", "Overtake"];

const TRACK_FLAGS: Record<string, { flag: string; country: string }> = {
  Melbourne: { flag: "🇦🇺", country: "Australia" },
  "Paul Ricard": { flag: "🇫🇷", country: "France" },
  Shanghai: { flag: "🇨🇳", country: "China" },
  "Sakhir (Bahrain)": { flag: "🇧🇭", country: "Bahrain" },
  Catalunya: { flag: "🇪🇸", country: "Spain" },
  Monaco: { flag: "🇲🇨", country: "Monaco" },
  Montreal: { flag: "🇨🇦", country: "Canada" },
  Silverstone: { flag: "🇬🇧", country: "United Kingdom" },
  Hungaroring: { flag: "🇭🇺", country: "Hungary" },
  Spa: { flag: "🇧🇪", country: "Belgium" },
  Monza: { flag: "🇮🇹", country: "Italy" },
  Singapore: { flag: "🇸🇬", country: "Singapore" },
  Suzuka: { flag: "🇯🇵", country: "Japan" },
  "Abu Dhabi": { flag: "🇦🇪", country: "UAE" },
  Texas: { flag: "🇺🇸", country: "USA" },
  Brazil: { flag: "🇧🇷", country: "Brazil" },
  Austria: { flag: "🇦🇹", country: "Austria" },
  Mexico: { flag: "🇲🇽", country: "Mexico" },
  "Baku (Azerbaijan)": { flag: "🇦🇿", country: "Azerbaijan" },
  Zandvoort: { flag: "🇳🇱", country: "Netherlands" },
  Imola: { flag: "🇮🇹", country: "Italy" },
  Jeddah: { flag: "🇸🇦", country: "Saudi Arabia" },
  Miami: { flag: "🇺🇸", country: "USA" },
  "Las Vegas": { flag: "🇺🇸", country: "USA" },
  Losail: { flag: "🇶🇦", country: "Qatar" },
  Madrid: { flag: "🇪🇸", country: "Spain" },
};

const SESSION_TYPE: Record<number, string> = {
  1: "P1",
  2: "P2",
  3: "P3",
  5: "Q1",
  6: "Q2",
  7: "Q3",
  15: "RACE",
  16: "RACE",
  17: "RACE",
  18: "TIME TRIAL",
};

type LivePayload = Record<string, unknown>;

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

export function isLivePayload(live: LivePayload | null | undefined): boolean {
  if (!live) return false;
  return num(live.session_uid) !== 0 || num(live.frame_identifier) > 0 || num(live.speed) > 0;
}

function driverCode(name: unknown, fallback: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0] || fallback;
  const letters = surname.replace(/[^A-Za-z]/g, "").toUpperCase();
  return letters.length >= 3 ? letters.slice(0, 3) : (letters || fallback).padEnd(3, "·");
}

function mapLeaderboard(live: LivePayload, mock: FigmaDashboardState): DriverStanding[] {
  const progress = arr<Record<string, unknown>>(live.cars_progress).filter((c) => {
    const status = num(c.result_status);
    return status === 2 || status === 3 || num(c.position) > 0;
  });
  if (progress.length < 2) return mock.leaderboard;

  const participants = arr<Record<string, unknown>>(live.participants);
  const compounds = arr<Record<string, unknown>>(live.cars_compounds);
  const playerIdx = num(live.player_car_index);
  const nameByIdx = new Map(participants.map((p) => [num(p.index ?? p.vehicle_idx), String(p.name ?? p.driver_name ?? "")]));
  const learnedSlicks = slickVisualByActual(compounds);
  const compoundByIdx = new Map(
    compounds.map((c) => [
      num(c.index),
      resolveTyreCompound(c.tyre_compound_visual, c.tyre_compound_actual, "medium", learnedSlicks),
    ]),
  );

  const ranked = [...progress].sort((a, b) => num(a.position) - num(b.position)).filter((c) => num(c.position) > 0);
  const slice = ranked.slice(0, Math.max(10, ranked.findIndex((c) => num(c.index) === playerIdx) + 1 || 10));

  return slice.map((c) => {
    const idx = num(c.index);
    const pos = num(c.position);
    const name = nameByIdx.get(idx) || `Car ${idx}`;
    return {
      position: pos,
      driverCode: idx === playerIdx ? "YOU" : driverCode(name, `C${idx}`),
      driverName: idx === playerIdx ? "Player" : name,
      gapMs: pos === 1 ? 0 : num(c.delta_to_leader_ms),
      intervalMs: pos === 1 ? 0 : num(c.delta_to_car_in_front_ms),
      compound: compoundByIdx.get(idx) ?? "medium",
      isPlayer: idx === playerIdx,
    };
  });
}

function mapCarStatus(live: LivePayload, mock: FigmaDashboardState, compound: TyreCompound) {
  const tyres = obj(live.tyres);
  const detail = obj(live.tyre_data);
  const damage = obj(live.car_damage);
  const surf = arr<number>(tyres.surface_temp);
  const inner = arr<number>(tyres.inner_temp);
  const pressure = arr<number>(tyres.pressure);
  const idx = { RL: 0, RR: 1, FL: 2, FR: 3 } as const;
  const corners = ["FL", "FR", "RL", "RR"] as const;
  const part: Record<(typeof corners)[number], CarPartId> = {
    FL: "tyreFL",
    FR: "tyreFR",
    RL: "tyreRL",
    RR: "tyreRR",
  };
  const wearKey = { FL: "tyre_wear_fl", FR: "tyre_wear_fr", RL: "tyre_wear_rl", RR: "tyre_wear_rr" } as const;
  const dmgKey = { FL: "tyre_damage_fl", FR: "tyre_damage_fr", RL: "tyre_damage_rl", RR: "tyre_damage_rr" } as const;

  const next = { ...mock.carStatus, tyres: { ...mock.carStatus.tyres } };
  for (const corner of corners) {
    const i = idx[corner];
    const wearRaw = num(detail[wearKey[corner]], mock.carStatus.tyres[corner].wearPct);
    next.tyres[corner] = {
      ...mock.carStatus.tyres[corner],
      compound,
      wearPct: wearRaw <= 1 ? wearRaw * 100 : wearRaw,
      surfaceTempC: num(surf[i], mock.carStatus.tyres[corner].surfaceTempC),
      innerTempC: inner.length ? num(inner[i]) : mock.carStatus.tyres[corner].innerTempC,
      pressurePsi: num(pressure[i], mock.carStatus.tyres[corner].pressurePsi),
      damagePct: num(damage[dmgKey[corner]], mock.carStatus.tyres[corner].damagePct),
      partId: part[corner],
      corner,
    };
  }
  next.frontWing = {
    ...mock.carStatus.frontWing,
    damagePct: num(damage.front_wing_damage, mock.carStatus.frontWing.damagePct),
  };
  next.rearWing = {
    ...mock.carStatus.rearWing,
    damagePct: num(damage.rear_wing_damage, mock.carStatus.rearWing.damagePct),
  };
  return next;
}

function recommendationFromLive(
  flag: RaceControlFlag,
  car: FigmaDashboardState["carStatus"],
  mock: FigmaDashboardState,
): FigmaDashboardState["recommendation"] {
  if (flag === "safety_car") {
    return {
      kind: "safety_car",
      title: "SAFETY CAR",
      lines: [
        "Follow Safety Car.",
        "Maintain delta below 10.0 s.",
        "Keep tyres and brakes in temperature.",
        "Prepare for possible restart.",
      ],
    };
  }
  if (flag === "virtual_safety_car") {
    return {
      kind: "safety_car",
      title: "VIRTUAL SAFETY CAR",
      lines: ["Maintain delta.", "Do not overtake.", "Keep tyres in the window."],
    };
  }
  if (flag === "red") {
    return {
      kind: "strategy",
      title: "RED FLAG",
      lines: ["Session suspended.", "Box if instructed.", "Preserve tyres and fuel."],
    };
  }
  if (car.frontWing.damagePct >= 15 || car.rearWing.damagePct >= 15) {
    const part = car.frontWing.damagePct >= car.rearWing.damagePct ? "Front wing" : "Rear wing";
    const dmg = Math.max(car.frontWing.damagePct, car.rearWing.damagePct);
    return {
      kind: "damage",
      title: "DAMAGE",
      lines: [
        `${part} damage detected.`,
        `Estimated lap-time loss: ${(dmg * 0.012).toFixed(2)} s/lap.`,
        "Consider replacement at next pit stop.",
      ],
    };
  }
  if (car.tyres.RL.wearPct >= 45 || car.tyres.RR.wearPct >= 45) {
    return {
      kind: "tyre_warning",
      title: "TYRE WARNING",
      lines: [
        "Rear-left degradation above expected.",
        "Reduce traction demand in low-speed exits.",
      ],
    };
  }
  return mock.recommendation;
}

export function mergeLiveIntoFigma(
  live: LivePayload | null,
  options: {
    flagOverride?: RaceControlFlag | null;
    chartLive?: TelemetryChartPoint[];
  } = {},
): FigmaDashboardState {
  const mock = MOCK_FIGMA_STATE;
  if (!isLivePayload(live) || !live) {
    const flag = options.flagOverride ?? mock.raceControl.flag;
    return {
      ...mock,
      raceControl: raceControlFromFlag(flag),
      recommendation: recommendationFromLive(flag, mock.carStatus, mock),
      trackMap: {
        ...mock.trackMap,
        scActive: flag === "safety_car",
        vscActive: flag === "virtual_safety_car",
      },
      origins: { ...mock.origins, raceControl: options.flagOverride ? "demo" : mock.origins.raceControl },
    };
  }

  const session = obj(live.session);
  const sessionData = obj(live.session_data);
  const lap = obj(live.lap);
  const fuel = obj(live.fuel);
  const battery = obj(live.battery);
  const race = obj(live.race_state);
  const tyreDetail = obj(live.tyre_data);
  const strategy = obj(live.strategy_data);
  const motion = obj(live.car_motion);
  const trackMap = obj(live.track_map);
  const driver = obj(live.driver_inputs);

  const circuit = String(session.track_name || mock.header.circuit);
  const geo = TRACK_FLAGS[circuit] ?? { flag: mock.header.countryFlag, country: mock.header.countryName };
  const compound = resolveTyreCompound(
    tyreDetail.tyre_compound_visual,
    tyreDetail.tyre_compound_actual,
    "medium",
    slickVisualByActual(arr(live.cars_compounds)),
  );

  const sc = flagFromSafetyCar(num(sessionData.safety_car_status ?? session.safety_car_status));
  const fia = flagFromFia(num(battery.vehicle_fia_flags, -1));
  const liveFlag: RaceControlFlag = sc ?? fia ?? "none";
  const flag = options.flagOverride ?? liveFlag;

  const carStatus = mapCarStatus(live, mock, compound);
  const leaderboard = mapLeaderboard(live, mock);
  const player = leaderboard.find((d) => d.isPlayer);
  const pos = player?.position ?? num(race.position, mock.position.position);
  const ahead = leaderboard.find((d) => d.position === pos - 1);
  const behind = leaderboard.find((d) => d.position === pos + 1);

  const fuelKg = num(fuel.in_tank ?? strategy.fuel_in_tank, mock.fuelErs.fuelKg);
  const fuelCap = num(fuel.capacity ?? strategy.fuel_capacity, 110);
  const ersJ = num(battery.ers_store_energy ?? strategy.ers_energy);
  const ersPct = num(battery.ers_store_pct, ersJ > 0 ? (ersJ / 4_000_000) * 100 : mock.fuelErs.ersBatteryPct);
  const throttle = num(driver.throttle ?? live.throttle);
  const brake = num(driver.brake ?? live.brake);

  const path = arr<{ x: number; z: number }>(trackMap.points);
  const px = num(obj(live.position).x ?? motion.pos_x, mock.trackMap.player?.x ?? 0);
  const pz = num(obj(live.position).z ?? motion.pos_z, mock.trackMap.player?.z ?? 0);
  const cars = arr<Record<string, unknown>>(live.cars);

  const wearVals = Object.values(carStatus.tyres).map((t) => t.wearPct);
  const avgWear = wearVals.reduce((a, b) => a + b, 0) / wearVals.length;

  const chartCurrent = options.chartLive?.length ? options.chartLive : mock.chart.current;

  return {
    ...mock,
    header: {
      circuit,
      countryFlag: geo.flag,
      countryName: geo.country,
      sessionType: SESSION_TYPE[num(session.session_type)] ?? mock.header.sessionType,
      currentLap: num(lap.current_lap_num ?? race.lap_number, mock.header.currentLap),
      totalLaps: num(session.total_laps, mock.header.totalLaps),
      ambientC: num(sessionData.air_temperature ?? session.air_temperature, mock.header.ambientC),
      trackC: num(sessionData.track_temperature ?? session.track_temperature, mock.header.trackC),
      sessionTimeS: num(live.session_time, mock.header.sessionTimeS),
      live: true,
    },
    raceControl: raceControlFromFlag(flag),
    leaderboard,
    carStatus,
    lapTiming: {
      currentLapMs: num(lap.current_ms ?? race.current_lap_time, mock.lapTiming.currentLapMs),
      lastLapMs: num(lap.last_ms ?? race.last_lap_time, mock.lapTiming.lastLapMs),
      bestLapMs: mock.lapTiming.bestLapMs,
      deltaMs:
        num(lap.last_ms ?? race.last_lap_time) && mock.lapTiming.bestLapMs
          ? num(lap.last_ms ?? race.last_lap_time) - mock.lapTiming.bestLapMs
          : mock.lapTiming.deltaMs,
    },
    position: {
      position: pos,
      positionChange: mock.position.positionChange,
      gapAheadMs: player?.intervalMs ?? num(race.delta_to_car_in_front, mock.position.gapAheadMs ?? 0),
      gapBehindMs: behind?.intervalMs ?? mock.position.gapBehindMs,
      aheadLabel: ahead ? `Gap to P${ahead.position}` : mock.position.aheadLabel,
      behindLabel: behind ? `Gap to P${behind.position}` : mock.position.behindLabel,
    },
    telemetry: {
      speedKph: num(live.speed ?? driver.speed, mock.telemetry.speedKph),
      gear: num(live.gear ?? driver.gear, mock.telemetry.gear),
      rpm: num(driver.engine_rpm ?? live.engine_rpm, mock.telemetry.rpm),
      throttlePct: throttle <= 1 ? throttle * 100 : throttle,
      brakePct: brake <= 1 ? brake * 100 : brake,
      drsOpen: num(driver.drs ?? live.drs) === 1,
      ersDeployPct: Math.max(0, Math.min(100, ersPct)),
      fuelRemainingKg: fuelKg,
    },
    strategy: {
      ...mock.strategy,
      currentCompound: compound,
      averageWearPct: Math.round(avgWear),
      tyreAgeLaps: num(tyreDetail.tyre_age_laps, mock.strategy.tyreAgeLaps),
    },
    fuelErs: {
      fuelKg,
      fuelPct: fuelCap > 0 ? (fuelKg / fuelCap) * 100 : mock.fuelErs.fuelPct,
      estimatedLaps: num(fuel.remaining_laps ?? strategy.fuel_remaining_laps, mock.fuelErs.estimatedLaps),
      estimatedFinishKg: mock.fuelErs.estimatedFinishKg,
      fuelDeltaKg: mock.fuelErs.fuelDeltaKg,
      ersBatteryPct: Math.max(0, Math.min(100, ersPct)),
      ersMode: ERS_MODE[num(battery.ers_deploy_mode ?? strategy.ers_deploy_mode)] ?? mock.fuelErs.ersMode,
      harvestedJ: num(battery.ers_harvested_mguk, mock.fuelErs.harvestedJ ?? 0) + num(battery.ers_harvested_mguh),
      deployedJ: num(battery.ers_deployed_this_lap, mock.fuelErs.deployedJ ?? 0),
    },
    trackMap: {
      name: circuit,
      lengthM: num(session.track_length_m, mock.trackMap.lengthM),
      path: path.length > 8 ? path : mock.trackMap.path,
      player: { x: px, z: pz },
      nearby: cars.length
        ? cars.slice(0, 8).map((c, i) => ({
            x: num(obj(c).x ?? obj(c).worldPositionX, px),
            z: num(obj(c).z ?? obj(c).worldPositionZ, pz),
            isPlayer: num(c.index) === num(live.player_car_index) || i === 0,
          }))
        : [{ x: px, z: pz, isPlayer: true }],
      scActive: flag === "safety_car",
      vscActive: flag === "virtual_safety_car",
    },
    chart: {
      current: chartCurrent,
      best: mock.chart.best,
      previous: mock.chart.previous,
    },
    recommendation: recommendationFromLive(flag, carStatus, mock),
    origins: {
      header: "live",
      leaderboard: leaderboard !== mock.leaderboard ? "live" : "demo",
      carStatus: "live",
      telemetry: "live",
      timing: "live",
      strategy: "live",
      chart: options.chartLive?.length ? "live" : "demo",
      trackMap: path.length > 8 ? "live" : "demo",
      fuelErs: "live",
      recommendation: "live",
      events: "demo",
      lastLaps: "demo",
      raceControl: options.flagOverride ? "demo" : "live",
    },
  };
}
