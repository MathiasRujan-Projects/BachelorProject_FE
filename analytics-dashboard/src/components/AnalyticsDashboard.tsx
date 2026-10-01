import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { formatLapTimeMs, sessionListLabel } from "../util/format";
import { filterByTimeWindow, filterPitMarkers, pitStopMarkers, timeAxisDomain, timeWindowForLap, uniqueLapsDescending } from "../util/lapFilter";
import { ThrottleBrakeChart } from "./ThrottleBrakeChart";
import { timeXAxisProps } from "./TimeXAxis";
import { TrackMap } from "./TrackMap";
import { ViewNav } from "./ViewNav";
import { WeatherSummary } from "./WeatherSummary";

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

function aggregateErsModes(points: TSPoint[]): { mode: string; samples: number }[] {
  const labels = ["None", "Medium", "Hotlap", "Overtake"];
  const counts: Record<number, number> = {};
  for (const p of points) {
    const mode = Number(p.ers_deploy_mode ?? 0);
    counts[mode] = (counts[mode] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([k, v]) => ({
      mode: labels[Number(k)] ?? `Mode ${k}`,
      samples: v,
    }))
    .sort((a, b) => a.mode.localeCompare(b.mode));
}

function ersFromSummary(s: SummaryResponse): { mode: string; samples: number }[] {
  const labels = ["None", "Medium", "Hotlap", "Overtake"];
  const entries = Object.entries(s.ers_deploy_mode_counts ?? {});
  if (!entries.length) return [];
  return entries
    .map(([k, v]) => ({
      mode: labels[Number(k)] ?? `Mode ${k}`,
      samples: Number(v),
    }))
    .filter((x) => x.samples > 0);
}

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function AnalyticsDashboard() {
  const { sessions, loading: loadingList, error: listError, reload } = useSessionList();
  const [sessionUid, setSessionUid] = useState<string | null>(null);
  const [lapFilter, setLapFilter] = useState<number | "all">("all");
  const { data, loading, error } = useSessionAnalytics(sessionUid);

  const raceRaw = data?.race.points ?? [];
  const tw = useMemo(() => timeWindowForLap(raceRaw, lapFilter), [raceRaw, lapFilter]);

  const driver = useMemo(() => filterByTimeWindow(data?.driver.points ?? [], tw), [data, tw]);
  const tyre = useMemo(() => filterByTimeWindow(data?.tyre.points ?? [], tw), [data, tw]);
  const strategy = useMemo(() => filterByTimeWindow(data?.strategy.points ?? [], tw), [data, tw]);
  const race = useMemo(() => filterByTimeWindow(raceRaw, tw), [raceRaw, tw]);
  const motion = useMemo(() => filterByTimeWindow(data?.motion.points ?? [], tw), [data, tw]);
  const xDomain = useMemo(() => timeAxisDomain(tw, driver.length ? driver : race), [tw, driver, race]);
  const pitTsAll = useMemo(() => pitStopMarkers(raceRaw), [raceRaw]);
  const pitTs = useMemo(() => filterPitMarkers(pitTsAll, tw), [pitTsAll, tw]);

  const lapOptions = useMemo(() => uniqueLapsDescending(raceRaw), [raceRaw]);
  const lapTimeData = useMemo(() => buildLapTimePerLap(raceRaw), [raceRaw]);
  const ersBars = useMemo(() => {
    if (!data) return [];
    const fromSummary = ersFromSummary(data.summary);
    if (fromSummary.length) return fromSummary;
    return aggregateErsModes(data.strategy.points);
  }, [data]);

  const positionMissing =
    race.length > 0 && race.every((p) => Number(p.position) === 0);
  const deltaMissing =
    race.length > 0 && race.every((p) => Number(p.delta_to_leader) === 0);
  const bestMs = data?.summary.best_lap_ms ?? null;
  const fastestLapNum = data?.summary.fastest_lap_number ?? null;

  const selectedMeta = sessions.find((s) => s.session_uid === sessionUid);

  return (
    <div className="analytics-shell">
      <aside className="analytics-sidebar">
        <div>
          <h1>Session analytics</h1>
          <p className="muted">Post-session charts from stored telemetry.</p>
        </div>

        <ViewNav current="charts" />

        <div>
          <label className="muted" htmlFor="sess">
            Session
          </label>
          <select
            id="sess"
            className="input"
            value={sessionUid ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              setSessionUid(v || null);
              setLapFilter("all");
            }}
          >
            <option value="">— Select —</option>
            {sessions.map((s) => (
              <option key={s.session_uid} value={s.session_uid}>
                {sessionListLabel(s)}
              </option>
            ))}
          </select>
          {loadingList && <p className="muted">Loading sessions…</p>}
          {listError && (
            <p className="muted" style={{ color: "#f5b7b1" }}>
              {listError}{" "}
              <button
                type="button"
                style={{
                  marginTop: 6,
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "1px solid #2a3346",
                  background: "#1c2230",
                  color: "#e8ecf7",
                  cursor: "pointer",
                  fontSize: "0.8rem",
                }}
                onClick={() => void reload()}
              >
                Retry
              </button>
            </p>
          )}
        </div>

        <div>
          <label className="muted" htmlFor="lap">
            Lap filter
          </label>
          <select
            id="lap"
            className="input"
            value={lapFilter === "all" ? "all" : String(lapFilter)}
            onChange={(e) => {
              const v = e.target.value;
              setLapFilter(v === "all" ? "all" : Number(v));
            }}
            disabled={!sessionUid || !lapOptions.length}
          >
            <option value="all">All laps</option>
            {lapOptions.map((ln) => (
              <option key={ln} value={ln}>
                Lap {ln}
              </option>
            ))}
          </select>
        </div>

        <nav className="analytics-nav" aria-label="Sections">
          <button type="button" onClick={() => scrollTo("analytics-header")}>
            Header
          </button>
          <button type="button" onClick={() => scrollTo("section-driving")}>
            Driving
          </button>
          <button type="button" onClick={() => scrollTo("section-tyres")}>
            Tyres
          </button>
          <button type="button" onClick={() => scrollTo("section-fuel")}>
            Fuel &amp; ERS
          </button>
          <button type="button" onClick={() => scrollTo("section-laps")}>
            Lap performance
          </button>
          <button type="button" onClick={() => scrollTo("section-track")}>
            Track map
          </button>
          <button type="button" onClick={() => scrollTo("section-summary")}>
            Summary
          </button>
        </nav>

        <a className="live-link" href="/">
          ← Live telemetry
        </a>
      </aside>

      <main className="analytics-main">
        {!sessionUid && (
          <div className="loading-banner">Select a session from the left to load time-series data.</div>
        )}
        {sessionUid && loading && <div className="loading-banner">Loading telemetry series…</div>}
        {sessionUid && error && <div className="error-banner">{error}</div>}

        {data && (
          <>
            <section className="section" id="analytics-header">
              <h2>Session overview</h2>
              <p className="sub">Track, conditions, and headline lap stats.</p>
              <div className="summary-grid">
                <div className="summary-tile">
                  <div className="k">Track</div>
                  <div className="v">{data.summary.track_name}</div>
                </div>
                <div className="summary-tile">
                  <div className="k">Length</div>
                  <div className="v">{data.summary.track_length_m} m</div>
                </div>
                <div className="summary-tile">
                  <div className="k">Laps (max seen)</div>
                  <div className="v">{data.summary.max_lap_number_seen}</div>
                </div>
                <WeatherSummary weather={data.summary.weather} timeline={data.summary.weather_timeline} />
                <div className="summary-tile">
                  <div className="k">Track / Air °C</div>
                  <div className="v">
                    {data.summary.track_temperature_c} / {data.summary.air_temperature_c}
                  </div>
                </div>
                <div className="summary-tile">
                  <div className="k">Best lap</div>
                  <div className="v">{formatLapTimeMs(data.summary.best_lap_ms)}</div>
                </div>
                <div className="summary-tile">
                  <div className="k">Avg lap</div>
                  <div className="v">{formatLapTimeMs(data.summary.average_lap_ms)}</div>
                </div>
                {selectedMeta && (
                  <div className="summary-tile">
                    <div className="k">Session span (game time)</div>
                    <div className="v">
                      {(selectedMeta.session_time_end - selectedMeta.session_time_start).toFixed(1)}s
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="section" id="section-driving">
              <h2>Driving analysis</h2>
              <p className="sub">
                {lapFilter === "all"
                  ? "Throttle, brake, speed, steering — time aligned to session start (t=0)."
                  : `Zoomed to lap ${lapFilter}. Time axis is that lap only, not the whole session.`}
              </p>

              <ThrottleBrakeChart driver={driver} pitTs={pitTs} xDomain={xDomain} />

              <div className="chart-card">
                <h3>Speed</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={driver} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    {pitTs.map((x) => (
                      <ReferenceLine key={`s-${x}`} x={x} stroke="#6c9eff" strokeDasharray="4 4" />
                    ))}
                    <Line type="monotone" dataKey="speed" stroke="#ff5b3d" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="chart-card">
                <h3>Steering</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={driver} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    {pitTs.map((x) => (
                      <ReferenceLine key={`st-${x}`} x={x} stroke="#6c9eff" strokeDasharray="4 4" />
                    ))}
                    <Line type="monotone" dataKey="steer" stroke="#a78bfa" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="section" id="section-tyres">
              <h2>Tyre analysis</h2>
              <p className="sub">Wear and surface temperature (null gaps when samples missing).</p>
              <div className="chart-card">
                <h3>Tyre wear (%)</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={tyre} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    <Legend />
                    <Line type="monotone" dataKey="tyre_wear_fl" name="FL" stroke="#fbbf24" dot={false} connectNulls />
                    <Line type="monotone" dataKey="tyre_wear_fr" name="FR" stroke="#f59e0b" dot={false} connectNulls />
                    <Line type="monotone" dataKey="tyre_wear_rl" name="RL" stroke="#38bdf8" dot={false} connectNulls />
                    <Line type="monotone" dataKey="tyre_wear_rr" name="RR" stroke="#22d3ee" dot={false} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-card">
                <h3>Surface temperature (°C)</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={tyre} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="tyre_temp_surface_fl"
                      name="FL"
                      stroke="#fbbf24"
                      dot={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="tyre_temp_surface_fr"
                      name="FR"
                      stroke="#f59e0b"
                      dot={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="tyre_temp_surface_rl"
                      name="RL"
                      stroke="#38bdf8"
                      dot={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="tyre_temp_surface_rr"
                      name="RR"
                      stroke="#22d3ee"
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="section" id="section-fuel">
              <h2>Fuel &amp; ERS</h2>
              <p className="sub">Tank level, energy store, deployment mode sample counts.</p>
              <div className="chart-card">
                <h3>Fuel in tank</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={strategy} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    {pitTs.map((x) => (
                      <ReferenceLine key={`f-${x}`} x={x} stroke="#6c9eff" strokeDasharray="4 4" />
                    ))}
                    <Line type="monotone" dataKey="fuel_in_tank" stroke="#34d399" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-card">
                <h3>ERS energy (J)</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={strategy} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    <Line type="monotone" dataKey="ers_energy" stroke="#60a5fa" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-card">
                <h3>ERS deploy mode (samples)</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={ersBars} margin={{ top: 8, right: 16, left: 0, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis dataKey="mode" stroke="#8b95a8" fontSize={11} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    <Bar dataKey="samples" fill="#6c9eff" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="section" id="section-laps">
              <h2>Lap performance</h2>
              <p className="sub">Lap times per lap number, gap to leader, race position vs time.</p>
              <div className="chart-card">
                <h3>Lap time (completed laps)</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={lapTimeData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis dataKey="lap" stroke="#8b95a8" fontSize={11} />
                    <YAxis stroke="#8b95a8" fontSize={11} domain={["auto", "auto"]} />
                    <Tooltip
                      contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }}
                      formatter={(v: number) => [`${Number(v).toFixed(3)} s`, "Lap time"]}
                      labelFormatter={(lap) => `Lap ${lap}`}
                    />
                    {fastestLapNum != null && (
                      <ReferenceLine x={fastestLapNum} stroke="#fbbf24" strokeDasharray="6 4" />
                    )}
                    <Line type="monotone" dataKey="lapTimeS" stroke="#ff5b3d" dot strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-card">
                <h3>Delta to leader (ms)</h3>
                {deltaMissing ? (
                  <p className="sub">
                    Every sample in this session is 0 ms. The gap was taken from the last car slot in the
                    lap packet, not from your car. Lap times above are still yours. A new session records
                    your gap.
                  </p>
                ) : null}
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={race} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis stroke="#8b95a8" fontSize={11} />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    {pitTs.map((x) => (
                      <ReferenceLine key={`d-${x}`} x={x} stroke="#6c9eff" strokeDasharray="4 4" />
                    ))}
                    <Line type="monotone" dataKey="delta_to_leader" stroke="#f472b6" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-card">
                <h3>Position vs time</h3>
                {positionMissing ? (
                  <p className="sub">
                    Every sample in this session is position 0, so the line cannot move. P1 is the top of
                    the scale. A new session keeps your race position.
                  </p>
                ) : null}
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={race} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
                    <XAxis {...timeXAxisProps(xDomain)} />
                    <YAxis
                      reversed
                      domain={[1, 20]}
                      allowDataOverflow
                      ticks={[1, 5, 10, 15, 20]}
                      stroke="#8b95a8"
                      fontSize={11}
                    />
                    <Tooltip contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }} />
                    {pitTs.map((x) => (
                      <ReferenceLine key={`pos-${x}`} x={x} stroke="#6c9eff" strokeDasharray="4 4" />
                    ))}
                    <Line type="monotone" dataKey="position" stroke="#a3e635" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="section" id="section-track">
              <h2>Track map</h2>
              <p className="sub">Racing line from car motion (X/Z). Respects lap filter when set.</p>
              <TrackMap points={motion} />
            </section>

            <section className="section" id="section-summary">
              <h2>Summary</h2>
              <p className="sub">Derived metrics (approximate where telemetry lacks lap-boundary sync).</p>
              <div className="summary-grid">
                <div className="summary-tile">
                  <div className="k">Best lap</div>
                  <div className="v">{formatLapTimeMs(bestMs)}</div>
                </div>
                <div className="summary-tile">
                  <div className="k">Average lap</div>
                  <div className="v">{formatLapTimeMs(data.summary.average_lap_ms)}</div>
                </div>
                <div className="summary-tile">
                  <div className="k">Tyre wear rate</div>
                  <div className="v">
                    {data.summary.tyre_wear_rate_avg_per_hour != null
                      ? `${data.summary.tyre_wear_rate_avg_per_hour} %/h`
                      : "—"}
                  </div>
                </div>
                <div className="summary-tile">
                  <div className="k">Fuel / lap (approx)</div>
                  <div className="v">
                    {data.summary.fuel_used_per_lap_kg_approx != null
                      ? `${data.summary.fuel_used_per_lap_kg_approx} kg`
                      : "—"}
                  </div>
                </div>
                <div className="summary-tile">
                  <div className="k">Pit stops (max seen)</div>
                  <div className="v">{data.summary.pit_stops}</div>
                </div>
                <div className="summary-tile">
                  <div className="k">Fastest lap #</div>
                  <div className="v">{fastestLapNum ?? "—"}</div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
