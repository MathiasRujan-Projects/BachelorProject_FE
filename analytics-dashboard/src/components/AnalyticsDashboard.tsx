import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useSessionAnalytics, useSessionList } from "../hooks/useSessionAnalytics";
import type { SummaryResponse, TSPoint } from "../types";
import { C, MONO, chartMargin, formatRaceClock, gridProps, legendProps, timeLabel, tooltipProps, yAxisProps } from "../util/chartTheme";
import { formatLapTimeMs, formatSessionDate, sessionListLabel, weatherLabel } from "../util/format";
import {
  filterByTimeWindow,
  filterPitMarkers,
  pitStopMarkers,
  timeAxisDomain,
  timeWindowForLap,
  uniqueLapsDescending,
} from "../util/lapFilter";
import { envelopeDecimate } from "../util/chartDecimate";
import { breakAtGaps, filterEventsByWindow, toChartEvents } from "../util/raceEvents";
import { AppShell } from "./AppShell";
import { Panel, SectionHead, Stat } from "./Panel";
import { RaceEventLegend, RaceTimeline } from "./RaceEventLegend";
import { pitLines, raceEventOverlays } from "./RaceEventOverlays";
import { LapCompare } from "./LapCompare";
import { ThrottleBrakeChart } from "./ThrottleBrakeChart";
import { timeXAxisProps } from "./TimeXAxis";
import { TrackMap } from "./TrackMap";
import { WeatherSummary } from "./WeatherSummary";

const ERS_LABELS = ["None", "Medium", "Hotlap", "Overtake"];
const ERS_COLORS = ["#5a6275", C.blue, C.purple, C.yellow];

const SECTIONS = [
  { id: "section-overview", label: "Overview" },
  { id: "section-driving", label: "Driving" },
  { id: "section-tyres", label: "Tyres" },
  { id: "section-fuel", label: "Fuel & ERS" },
  { id: "section-laps", label: "Lap performance" },
  { id: "section-compare", label: "Lap comparison" },
  { id: "section-track", label: "Track & summary" },
];

function buildLapTimePerLap(race: TSPoint[]) {
  const m = new Map<number, number>();
  for (const p of race) {
    const ln = Number(p.lap_number);
    const lt = Number(p.last_lap_time);
    if (ln >= 2 && lt > 500) m.set(ln, lt);
  }
  return Array.from(m.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([lap, ms]) => ({ lap, lapTimeS: ms / 1000, lapTimeMs: ms }));
}

function aggregateErsModes(points: TSPoint[]): { mode: string; code: number; samples: number }[] {
  const counts: Record<number, number> = {};
  for (const p of points) {
    const mode = Number(p.ers_deploy_mode ?? 0);
    counts[mode] = (counts[mode] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([k, v]) => ({ mode: ERS_LABELS[Number(k)] ?? `Mode ${k}`, code: Number(k), samples: v }))
    .sort((a, b) => a.code - b.code);
}

function ersFromSummary(s: SummaryResponse): { mode: string; code: number; samples: number }[] {
  const entries = Object.entries(s.ers_deploy_mode_counts ?? {});
  if (!entries.length) return [];
  return entries
    .map(([k, v]) => ({ mode: ERS_LABELS[Number(k)] ?? `Mode ${k}`, code: Number(k), samples: Number(v) }))
    .filter((x) => x.samples > 0)
    .sort((a, b) => a.code - b.code);
}

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function sessionFromHash(): string | null {
  const m = window.location.hash.match(/^#\/?charts\/(-?\d+)/i);
  return m ? m[1] : null;
}

export function AnalyticsDashboard() {
  const { sessions, loading: loadingList, error: listError, reload } = useSessionList();
  const [sessionUid, setSessionUid] = useState<string | null>(sessionFromHash);
  const [lapFilter, setLapFilter] = useState<number | "all">("all");
  const { data, loading, error } = useSessionAnalytics(sessionUid);

  useEffect(() => {
    const hash = sessionUid ? `#charts/${sessionUid}` : "#charts";
    if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
  }, [sessionUid]);

  const raceRaw = data?.race.points ?? [];
  const tw = useMemo(() => timeWindowForLap(raceRaw, lapFilter), [raceRaw, lapFilter]);

  const driver = useMemo(() => breakAtGaps(filterByTimeWindow(data?.driver.points ?? [], tw)), [data, tw]);
  const tyre = useMemo(() => breakAtGaps(filterByTimeWindow(data?.tyre.points ?? [], tw)), [data, tw]);
  const strategy = useMemo(() => breakAtGaps(filterByTimeWindow(data?.strategy.points ?? [], tw)), [data, tw]);
  const race = useMemo(() => breakAtGaps(filterByTimeWindow(raceRaw, tw)), [raceRaw, tw]);
  const motion = useMemo(() => filterByTimeWindow(data?.motion.points ?? [], tw), [data, tw]);
  const driverView = useMemo(() => envelopeDecimate(driver), [driver]);
  const tyreView = useMemo(() => envelopeDecimate(tyre), [tyre]);
  const strategyView = useMemo(() => envelopeDecimate(strategy), [strategy]);
  const raceView = useMemo(() => envelopeDecimate(race), [race]);
  const xDomain = useMemo(() => timeAxisDomain(tw, driver.length ? driver : race), [tw, driver, race]);
  const pitTsAll = useMemo(() => pitStopMarkers(raceRaw), [raceRaw]);
  const pitTs = useMemo(() => filterPitMarkers(pitTsAll, tw), [pitTsAll, tw]);
  const allEvents = useMemo(() => {
    const origin = data?.driver.time_origin_session_time ?? data?.race.time_origin_session_time ?? 0;
    return toChartEvents(data?.events.periods ?? [], data?.events.markers ?? [], origin);
  }, [data]);
  const chartEvents = useMemo(
    () => filterEventsByWindow(allEvents.periods, allEvents.markers, tw),
    [allEvents, tw],
  );

  const lapOptions = useMemo(() => uniqueLapsDescending(raceRaw), [raceRaw]);
  const lapTimeData = useMemo(() => buildLapTimePerLap(raceRaw), [raceRaw]);
  const ersBars = useMemo(() => {
    if (!data) return [];
    const fromSummary = ersFromSummary(data.summary);
    if (fromSummary.length) return fromSummary;
    return aggregateErsModes(data.strategy.points);
  }, [data]);

  const positionMissing = race.length > 0 && race.every((p) => p.position == null || Number(p.position) === 0);
  const deltaMissing = race.length > 0 && race.every((p) => p.delta_to_leader == null || Number(p.delta_to_leader) === 0);
  const summary = data?.summary;
  const bestMs = summary?.best_lap_ms ?? null;
  const fastestLapNum = summary?.fastest_lap_number ?? null;
  const selectedMeta = sessions.find((s) => s.session_uid === sessionUid);
  const span = selectedMeta ? selectedMeta.session_time_end - selectedMeta.session_time_start : null;
  const charts = (key: string) => [...pitLines(pitTs, key), ...raceEventOverlays(chartEvents.periods, chartEvents.markers)];

  const strip = [
    { k: "Circuit", v: summary?.track_name ?? "—" },
    {
      k: "Laps",
      v: summary ? `${summary.max_lap_number_seen}${summary.total_laps_configured ? ` / ${summary.total_laps_configured}` : ""}` : "—",
      mono: true,
    },
    { k: "Best lap", v: formatLapTimeMs(bestMs), mono: true },
    { k: "Weather", v: summary ? weatherLabel(summary.weather) : "—" },
    {
      k: "Track / Air",
      v: summary ? `${summary.track_temperature_c}° / ${summary.air_temperature_c}°` : "—",
      mono: true,
    },
  ];

  const controls = (
    <>
      <label className="field">
        <span>Session</span>
        <select
          className="input"
          value={sessionUid ?? ""}
          onChange={(e) => {
            setSessionUid(e.target.value || null);
            setLapFilter("all");
          }}
        >
          <option value="">— Select a session —</option>
          {sessions.map((s) => (
            <option key={s.session_uid} value={s.session_uid}>
              {sessionListLabel(s)}
            </option>
          ))}
        </select>
      </label>
      <label className="field field--lap">
        <span>Lap</span>
        <select
          className="input"
          value={lapFilter === "all" ? "all" : String(lapFilter)}
          onChange={(e) => setLapFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
          disabled={!sessionUid || !lapOptions.length}
        >
          <option value="all">All laps</option>
          {lapOptions.map((ln) => (
            <option key={ln} value={ln}>
              Lap {ln}
            </option>
          ))}
        </select>
      </label>
      {lapFilter !== "all" ? (
        <button type="button" className="pill-btn pill-btn--on" onClick={() => setLapFilter("all")}>
          Lap {lapFilter} <span aria-hidden>×</span>
        </button>
      ) : null}
      <nav className="jump" aria-label="Sections">
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" onClick={() => scrollTo(s.id)} disabled={!data}>
            {s.label}
          </button>
        ))}
      </nav>
      <div className="control-status">
        {loadingList ? <span className="status-pill">Loading sessions…</span> : null}
        {sessionUid && loading ? <span className="status-pill status-pill--busy">Loading telemetry…</span> : null}
        {listError ? (
          <span className="status-pill status-pill--bad">
            {listError}
            <button type="button" onClick={() => void reload()}>
              Retry
            </button>
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <AppShell view="charts" subtitle="Session analytics" strip={strip} controls={controls}>
      {!sessionUid && (
        <div className="empty-state">
          <span className="empty-f1" />
          <h2>Pick a session</h2>
          <p>Choose a stored race from the session menu above to load its telemetry.</p>
        </div>
      )}
      {sessionUid && error && <div className="banner banner--bad">{error}</div>}

      {data && summary && (
        <>
          <SectionHead
            id="section-overview"
            title="Session overview"
            sub={selectedMeta ? `${summary.track_name} · ${formatSessionDate(selectedMeta.first_seen_at)}` : summary.track_name}
          />
          <div className="grid grid--overview">
            <Panel title="Race summary" className="hero-panel">
              <div className="hero-track">
                <span className="hero-track__name">{summary.track_name}</span>
                <span className="hero-track__meta mono">
                  {summary.track_length_m ? `${(summary.track_length_m / 1000).toFixed(3)} km` : "Length n/a"}
                  {" · "}
                  {summary.max_lap_number_seen} laps
                </span>
              </div>
              <div className="stats">
                <Stat label="Best lap" value={formatLapTimeMs(bestMs)} tone="best" />
                <Stat label="Avg lap" value={formatLapTimeMs(summary.average_lap_ms)} />
                <Stat label="Fastest lap" value={fastestLapNum != null ? `L${fastestLapNum}` : "—"} />
                <Stat label="Pit stops" value={summary.pit_stops} />
                <Stat label="Session span" value={span != null ? formatRaceClock(span) : "—"} />
                <Stat label="Track / Air" value={`${summary.track_temperature_c}° / ${summary.air_temperature_c}°`} />
              </div>
              <WeatherSummary weather={summary.weather} timeline={summary.weather_timeline} />
            </Panel>

            <Panel
              title="Race control"
              tag={<span className="panel-tag">{lapFilter === "all" ? "Click a lap to zoom" : `Lap ${lapFilter}`}</span>}
            >
              <RaceTimeline
                race={raceRaw}
                periods={allEvents.periods}
                markers={allEvents.markers}
                pitTs={pitTsAll}
                selectedLap={lapFilter}
                onSelectLap={setLapFilter}
              />
              <RaceEventLegend periods={allEvents.periods} markers={allEvents.markers} hasPits={pitTsAll.length > 0} />
            </Panel>
          </div>

          <SectionHead
            id="section-driving"
            title="Driving analysis"
            sub={
              lapFilter === "all"
                ? "Whole race, time from lights out. Shaded bands are flags, safety cars and red flags."
                : `Zoomed to lap ${lapFilter}.`
            }
          />
          <ThrottleBrakeChart
            driver={driver}
            pitTs={pitTs}
            xDomain={xDomain}
            events={chartEvents}
            sessionUid={sessionUid}
            vehicleIdx={data.driver.vehicle_idx}
            timeOrigin={data.driver.time_origin_session_time}
          />
          <div className="grid grid--2">
            <Panel title="Speed" tag={<span className="panel-tag mono">km/h</span>}>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={driverView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} />
                  {charts("s")}
                  <Line type="linear" dataKey="speed" name="Speed" stroke={C.speed} dot={false} strokeWidth={1.6} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Steering" tag={<span className="panel-tag mono">−1 … 1</span>}>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={driverView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} />
                  {charts("st")}
                  <ReferenceLine y={0} stroke="#3a4255" />
                  <Line type="linear" dataKey="steer" name="Steer" stroke={C.steer} dot={false} strokeWidth={1.4} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          <SectionHead id="section-tyres" title="Tyre analysis" sub="Wear and surface temperature per corner." />
          <div className="grid grid--2">
            <Panel title="Tyre wear" tag={<span className="panel-tag mono">%</span>}>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={tyreView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} formatter={(v: number) => `${Number(v).toFixed(1)}%`} />
                  <Legend {...legendProps} />
                  {charts("w")}
                  <Line type="linear" dataKey="tyre_wear_fl" name="FL" stroke={C.tyre.FL} dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="tyre_wear_fr" name="FR" stroke={C.tyre.FR} dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="tyre_wear_rl" name="RL" stroke={C.tyre.RL} dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="tyre_wear_rr" name="RR" stroke={C.tyre.RR} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Surface temperature" tag={<span className="panel-tag mono">°C</span>}>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={tyreView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} formatter={(v: number) => `${Math.round(Number(v))}°C`} />
                  <Legend {...legendProps} />
                  {charts("tt")}
                  <Line type="linear" dataKey="tyre_temp_surface_fl" name="FL" stroke={C.tyre.FL} dot={false} strokeWidth={1.2} isAnimationActive={false} />
                  <Line type="linear" dataKey="tyre_temp_surface_fr" name="FR" stroke={C.tyre.FR} dot={false} strokeWidth={1.2} isAnimationActive={false} />
                  <Line type="linear" dataKey="tyre_temp_surface_rl" name="RL" stroke={C.tyre.RL} dot={false} strokeWidth={1.2} isAnimationActive={false} />
                  <Line type="linear" dataKey="tyre_temp_surface_rr" name="RR" stroke={C.tyre.RR} dot={false} strokeWidth={1.2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          <SectionHead id="section-fuel" title="Fuel & ERS" sub="Tank level, energy store and how long each deployment mode was used." />
          <div className="grid grid--3">
            <Panel title="Fuel in tank" tag={<span className="panel-tag mono">kg</span>}>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={strategyView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} formatter={(v: number) => `${Number(v).toFixed(2)} kg`} />
                  {charts("f")}
                  <Line type="linear" dataKey="fuel_in_tank" name="Fuel" stroke={C.orange} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="ERS store" tag={<span className="panel-tag mono">MJ</span>}>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={strategyView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} tickFormatter={(v) => (Number(v) / 1e6).toFixed(1)} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} formatter={(v: number) => `${(Number(v) / 1e6).toFixed(2)} MJ`} />
                  {charts("e")}
                  <Line type="linear" dataKey="ers_energy" name="ERS" stroke={C.purple} dot={false} strokeWidth={1.6} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="ERS deploy mode" tag={<span className="panel-tag">Samples</span>}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={ersBars} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="mode" stroke={C.axis} tickLine={false} tick={{ fill: C.tick, fontSize: 11, fontWeight: 700 }} />
                  <YAxis {...yAxisProps} />
                  <Tooltip {...tooltipProps} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="samples" name="Samples" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {ersBars.map((b) => (
                      <Cell key={b.code} fill={ERS_COLORS[b.code] ?? C.tick} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          <SectionHead id="section-laps" title="Lap performance" sub="Lap times, gap to the leader and race position." />
          <Panel
            title="Lap time"
            className="panel--wide"
            tag={
              <div className="legend">
                <span><i style={{ background: C.red }} />Lap time</span>
                <span><i style={{ background: C.purple }} />Fastest lap</span>
              </div>
            }
          >
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={lapTimeData} margin={chartMargin}>
                <CartesianGrid {...gridProps} />
                <XAxis
                  dataKey="lap"
                  stroke={C.axis}
                  tickLine={false}
                  tick={{ fill: C.tick, fontSize: 11, fontFamily: MONO }}
                  tickFormatter={(v) => `L${v}`}
                />
                <YAxis {...yAxisProps} width={64} domain={["auto", "auto"]} tickFormatter={(v) => formatLapTimeMs(Number(v) * 1000).replace(/^00:/, "")} />
                <Tooltip
                  {...tooltipProps}
                  formatter={(v: number) => [formatLapTimeMs(Number(v) * 1000), "Lap time"]}
                  labelFormatter={(lap) => `Lap ${lap}`}
                />
                {fastestLapNum != null && (
                  <ReferenceLine x={fastestLapNum} stroke={C.purple} strokeDasharray="6 4" />
                )}
                {lapFilter !== "all" && <ReferenceLine x={lapFilter} stroke={C.text} strokeOpacity={0.5} />}
                <Line
                  type="monotone"
                  dataKey="lapTimeS"
                  stroke={C.red}
                  strokeWidth={2}
                  isAnimationActive={false}
                  dot={(props: { cx?: number; cy?: number; payload?: { lap: number } }) => {
                    const fastest = props.payload?.lap === fastestLapNum;
                    return (
                      <circle
                        key={`dot-${props.payload?.lap}`}
                        cx={props.cx}
                        cy={props.cy}
                        r={fastest ? 5 : 3}
                        fill={fastest ? C.purple : "#0b0d12"}
                        stroke={fastest ? C.purple : C.red}
                        strokeWidth={2}
                      />
                    );
                  }}
                  activeDot={{ r: 6, fill: C.red, stroke: "#fff" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </Panel>
          <div className="grid grid--2">
            <Panel title="Gap to leader" tag={<span className="panel-tag mono">ms</span>}>
              {deltaMissing ? (
                <p className="panel-note">
                  Every sample in this session is 0 ms: the gap was read from the wrong car slot. Lap times are still
                  yours, and newer sessions record your gap.
                </p>
              ) : null}
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={raceView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis {...yAxisProps} width={60} />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} />
                  {charts("d")}
                  <Line type="linear" dataKey="delta_to_leader" name="Gap" stroke={C.pink} dot={false} strokeWidth={1.8} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Position" tag={<span className="panel-tag">P1 at top</span>}>
              {positionMissing ? (
                <p className="panel-note">
                  Every sample in this session is position 0, so the line cannot move. Newer sessions keep your race
                  position.
                </p>
              ) : null}
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={raceView} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis {...timeXAxisProps(xDomain)} />
                  <YAxis
                    {...yAxisProps}
                    reversed
                    domain={[1, 22]}
                    allowDataOverflow
                    ticks={[1, 5, 10, 15, 20]}
                    tickFormatter={(v) => `P${v}`}
                  />
                  <Tooltip {...tooltipProps} labelFormatter={timeLabel} formatter={(v: number) => `P${v}`} />
                  {charts("pos")}
                  <Line type="stepAfter" dataKey="position" name="Position" stroke={C.green} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          <SectionHead
            id="section-compare"
            title="Lap comparison"
            sub="Put up to five laps side by side and watch them run the same stretch of track."
          />
          <LapCompare
            key={sessionUid}
            sessionUid={sessionUid}
            vehicleIdx={data.race.vehicle_idx}
            race={raceRaw}
            raceOrigin={data.race.time_origin_session_time}
          />

          <SectionHead id="section-track" title="Track & summary" sub="Racing line from car motion and derived race metrics." />
          <div className="grid grid--track">
            <Panel title="Track map" tag={<span className="panel-tag">{lapFilter === "all" ? "Whole race" : `Lap ${lapFilter}`}</span>}>
              <TrackMap points={motion} />
            </Panel>
            <Panel title="Summary" hint="Approximate where telemetry lacks lap-boundary sync.">
              <div className="stats stats--col">
                <Stat label="Best lap" value={formatLapTimeMs(bestMs)} tone="best" />
                <Stat label="Average lap" value={formatLapTimeMs(summary.average_lap_ms)} />
                <Stat label="Fastest lap #" value={fastestLapNum ?? "—"} />
                <Stat
                  label="Tyre wear rate"
                  value={summary.tyre_wear_rate_avg_per_hour != null ? `${summary.tyre_wear_rate_avg_per_hour} %/h` : "—"}
                />
                <Stat
                  label="Fuel per lap"
                  value={summary.fuel_used_per_lap_kg_approx != null ? `${summary.fuel_used_per_lap_kg_approx} kg` : "—"}
                />
                <Stat label="Pit stops" value={summary.pit_stops} />
              </div>
            </Panel>
          </div>
        </>
      )}
    </AppShell>
  );
}
