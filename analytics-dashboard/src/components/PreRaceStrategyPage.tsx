import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  checkStrategyCompatibility,
  copyStrategy,
  deleteStrategy,
  evaluateStrategy,
  fetchLiveStrategy,
  fetchPlannerCatalog,
  fetchSavedStrategies,
  fetchSavedStrategy,
  optimizeStrategy,
  recalculateStrategy,
  renameStrategy,
  saveStrategyPlan,
} from "../api/client";
import { AppShell } from "./AppShell";
import { ComparisonPanel, type PanelDelta } from "./strategy/ComparisonPanel";
import { StrategySequence, roleColor, stintsOf, type TyreRole } from "./strategy/StrategySequence";
import { TyreChart, chartMarkerLeft, lapAtRatio } from "./strategy/TyreChart";

type Stop = { lap: number; compound: number };
type LapPoint = {
  lap: number;
  compound: number;
  life_pct: number;
  penalty_ms: number;
  stint: number;
  compound_name?: string;
};
type Circuit = {
  track_id: number;
  name: string;
  full_laps: number | null;
  distance_known: boolean;
  in_prior: boolean;
  presets: Record<string, { laps: number; also_accepted: number[]; note?: string | null }>;
};

const CODES: Record<number, string> = { 16: "C5", 17: "C4", 18: "C3", 19: "C2", 20: "C1", 21: "C0" };
/** The planner's stated default when sets are not entered (allocation_source "assumed_c5_c4_c3"). */
const ASSUMED_ROLES: Record<number, TyreRole> = { 16: "Soft", 17: "Medium", 18: "Hard" };

function label(code: number) {
  return CODES[code] || `C${code}`;
}

function seconds(ms: number) {
  const sign = ms > 0 ? "+" : ms < 0 ? "−" : "";
  return `${sign}${Math.abs(ms / 1000).toFixed(3)} s`;
}

function stopsFromPlan(plan: Record<string, unknown> | undefined): Stop[] {
  const laps = Array.isArray(plan?.pit_laps) ? plan.pit_laps : [];
  const codes = Array.isArray(plan?.compound_codes) ? plan.compound_codes : [];
  return laps.map((lap, index) => ({ lap: Number(lap), compound: Number(codes[index]) }));
}

function rolesOf(families: Array<{ role: string; code: number }>): Record<number, TyreRole> {
  const roles: Record<number, TyreRole> = {};
  families.forEach((item) => {
    if (roles[item.code] == null) roles[item.code] = item.role as TyreRole;
  });
  return roles;
}

function asPoints(value: unknown): LapPoint[] {
  return Array.isArray(value) ? (value as LapPoint[]) : [];
}

export function PreRaceStrategyPage() {
  const [mode, setMode] = useState<"offline" | "live">("offline");
  const [circuits, setCircuits] = useState<Circuit[]>([]);
  const [trackId, setTrackId] = useState(19);
  const [distance, setDistance] = useState("100%");
  const [customLaps, setCustomLaps] = useState("40");
  const [families, setFamilies] = useState([
    { role: "Soft", code: 16, count: 1 },
    { role: "Medium", code: 17, count: 2 },
    { role: "Hard", code: 18, count: 1 },
  ]);
  const [startCode, setStartCode] = useState(17);
  const [pitLoss, setPitLoss] = useState("");
  const [allocationTouched, setAllocationTouched] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [rightTab, setRightTab] = useState<"custom" | "game">("custom");
  const [documentPlan, setDocumentPlan] = useState<Record<string, unknown> | null>(null);
  const [custom, setCustom] = useState<Stop[]>([]);
  const [evaluation, setEvaluation] = useState<Record<string, unknown> | null>(null);
  const [profiles, setProfiles] = useState<{ reference: LapPoint[]; custom: LapPoint[]; scale: number }>({ reference: [], custom: [], scale: 1 });
  const [pending, setPending] = useState(false);
  const [gameStops, setGameStops] = useState<Stop[]>([]);
  const [gameName, setGameName] = useState("F1 26 strategy");
  const [gameReported, setGameReported] = useState("");
  const [gameEval, setGameEval] = useState<Record<string, unknown> | null>(null);
  const [saved, setSaved] = useState<Array<Record<string, unknown>>>([]);
  const [saveName, setSaveName] = useState("Mexico 100");
  const [liveInfo, setLiveInfo] = useState<Record<string, unknown> | null>(null);
  const [compatibility, setCompatibility] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [planRoles, setPlanRoles] = useState<Record<number, TyreRole> | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const customRef = useRef<Stop[]>([]);
  const requestRef = useRef(0);
  const dragging = useRef(false);

  const circuit = circuits.find((item) => item.track_id === trackId);
  const recommended = (documentPlan?.recommended || null) as Record<string, unknown> | null;
  const totalLaps = Number((documentPlan?.session as Record<string, unknown> | undefined)?.total_laps || circuit?.presets?.[distance]?.laps || 0);
  const minStint = Number((documentPlan?.assumptions as Record<string, unknown> | undefined)?.min_stint_laps || 3);
  const compounds = useMemo(() => [...new Set(families.map((family) => family.code))], [families]);
  const referenceStops = stopsFromPlan(recommended || undefined);
  const gameProfile = asPoints(gameEval?.custom_profile);
  const penaltyScale = Math.max(profiles.scale, Number(gameEval?.penalty_scale_ms || 1));

  useEffect(() => {
    fetchPlannerCatalog().then((catalog) => setCircuits(catalog.circuits)).catch((err: Error) => setError(err.message));
    fetchSavedStrategies().then((payload) => setSaved(payload.strategies)).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode !== "live") return;
    fetchLiveStrategy().then(setLiveInfo).catch((err: Error) => setError(err.message));
  }, [mode]);

  function refreshSaved() {
    fetchSavedStrategies().then((payload) => setSaved(payload.strategies)).catch(() => {});
  }

  function configBody() {
    const counts: Record<string, number> = {};
    families.forEach((family) => {
      counts[String(family.code)] = (counts[String(family.code)] || 0) + family.count;
    });
    return {
      mode: "offline" as const,
      track_id: trackId,
      distance,
      total_laps: distance === "custom" ? Number(customLaps) : undefined,
      start_compound: startCode,
      set_counts: counts,
      allocation_source: allocationTouched ? "specified" : "assumed_c5_c4_c3",
      weather: 0,
      pit_loss_ms: pitLoss === "" ? undefined : Number(pitLoss),
    };
  }

  function price(stops: Stop[], generation: number, source = documentPlan) {
    if (!source) return;
    setPending(true);
    setEvaluation(null);
    const reference = stopsFromPlan((source.recommended || undefined) as Record<string, unknown>);
    evaluateStrategy({ optimized: source, stops, reference })
      .then((result) => {
        if (generation !== requestRef.current) return;
        setEvaluation(result);
        setProfiles({
          reference: asPoints(result.reference_profile),
          custom: asPoints(result.custom_profile),
          scale: Number(result.penalty_scale_ms || 1),
        });
        setError("");
      })
      .catch((err: Error) => {
        if (generation !== requestRef.current) return;
        setEvaluation(null);
        setError(err.message);
      })
      .finally(() => {
        if (generation === requestRef.current) setPending(false);
      });
  }

  async function optimize(body?: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setEvaluation(null);
    setGameEval(null);
    setCompatibility(null);
    try {
      const next = await optimizeStrategy(body || configBody());
      if (next.status === "unavailable") {
        setDocumentPlan(null);
        setCustom([]);
        setError(String(next.reason || "No strategy was calculated."));
        return;
      }
      const stops = stopsFromPlan(next.recommended as Record<string, unknown>);
      customRef.current = stops;
      setPlanRoles(body ? null : rolesOf(families));
      setDocumentPlan(next);
      setCustom(stops);
      setGameStops(stops.map((stop) => ({ ...stop })));
      const session = next.session as Record<string, unknown> | undefined;
      if (session?.track_name) setSaveName(`${session.track_name} ${session.total_laps}`);
      const generation = ++requestRef.current;
      price(stops, generation, next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The optimizer did not answer.");
    } finally {
      setBusy(false);
    }
  }

  function updateCustom(stops: Stop[], immediate = false) {
    customRef.current = stops;
    setCustom(stops);
    if (dragging.current && !immediate) return;
    setPending(true);
    setEvaluation(null);
    const generation = ++requestRef.current;
    window.setTimeout(() => price(stops, generation), immediate ? 0 : 220);
  }

  function movePit(index: number, lap: number, immediate = false) {
    const next = customRef.current.map((stop) => ({ ...stop }));
    if (!next[index]) return;
    const previous = index === 0 ? minStint : next[index - 1].lap + minStint;
    const following = index === next.length - 1 ? totalLaps - minStint : next[index + 1].lap - minStint;
    next[index] = { ...next[index], lap: Math.min(following, Math.max(previous, Math.round(lap))) };
    updateCustom(next, immediate);
  }

  function onDrag(index: number, event: PointerEvent) {
    const bounds = trackRef.current?.getBoundingClientRect();
    if (!bounds || !totalLaps) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    movePit(index, lapAtRatio(ratio, totalLaps));
  }

  function addStop() {
    if (!totalLaps) return;
    const bounds = [0, ...custom.map((stop) => stop.lap), totalLaps];
    let longest = 0;
    let at = 0;
    bounds.slice(0, -1).forEach((start, index) => {
      const length = bounds[index + 1] - start;
      if (length > longest) {
        longest = length;
        at = index;
      }
    });
    if (longest < minStint * 2) {
      setError("No stint is long enough to split.");
      return;
    }
    const used = new Map<number, number>();
    custom.forEach((stop) => used.set(stop.compound, (used.get(stop.compound) || 0) + 1));
    const spare = families.find((family) => family.count - (family.code === startCode ? 1 : 0) > (used.get(family.code) || 0));
    const compound = spare?.code || startCode;
    const next = custom.map((stop) => ({ ...stop }));
    next.splice(at, 0, { lap: bounds[at] + Math.floor(longest / 2), compound });
    updateCustom(next, true);
  }

  function removeStop(index: number) {
    updateCustom(custom.filter((_, item) => item !== index), true);
  }

  async function optimizeLive() {
    setBusy(true);
    setError("");
    try {
      const info = await fetchLiveStrategy();
      setLiveInfo(info);
      const live = info.live as Record<string, unknown> | undefined;
      if (live?.stale) {
        setError(String(live.reason || "No current session."));
        return;
      }
      await optimize({ mode: "live" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live session was not readable.");
    } finally {
      setBusy(false);
    }
  }

  async function openSaved(id: string) {
    const item = await fetchSavedStrategy(id);
    const optimized = item.optimized as Record<string, unknown>;
    setDocumentPlan(optimized);
    setMode("offline");
    const config = item.config as Record<string, unknown>;
    setPlanRoles(config?.allocation_source === "assumed_c5_c4_c3" ? ASSUMED_ROLES : null);
    if (config?.track_id) setTrackId(Number(config.track_id));
    if (config?.distance) setDistance(String(config.distance));
    if (config?.start_compound) setStartCode(Number(config.start_compound));
    const stored = (item.custom as Record<string, unknown> | undefined)?.stops;
    const stops = Array.isArray(stored) && stored.length ? (stored as Stop[]) : stopsFromPlan(optimized.recommended as Record<string, unknown>);
    customRef.current = stops;
    setCustom(stops);
    setSaveName(String(item.name || "Strategy"));
    const generation = ++requestRef.current;
    price(stops, generation, optimized);
    setCompatibility(await checkStrategyCompatibility(item));
  }

  const historical = (documentPlan?.historical || {}) as Record<string, unknown>;
  const warnings = Array.isArray(documentPlan?.warnings) ? documentPlan.warnings.map(String) : [];
  const alternatives = Array.isArray(documentPlan?.alternatives) ? (documentPlan.alternatives as Array<Record<string, unknown>>) : [];
  const reasons = (documentPlan?.stop_count_reasons || {}) as Record<string, string | null>;
  const operational = (liveInfo?.operational || {}) as Record<string, unknown>;
  const allocationLine = allocationTouched
    ? `Dry green flag · ${families.map((family) => `${family.role[0]}=${label(family.code)}×${family.count}`).join(" / ")} · Sets entered here`
    : "Dry green flag · S=C5 / M=C4 / H=C3 · Assumed tyre allocation";
  const rightEval = rightTab === "game" ? gameEval : evaluation;
  const presetNote = circuit?.presets?.[distance]?.note;
  const setupRoles = rolesOf(families);
  const describe = (code: number) => ({ role: planRoles?.[code] ?? null, name: label(code) });
  const colorOf = (code: number) => roleColor(planRoles?.[code] ?? null);
  const nameOf = (code: number) => (planRoles?.[code] ? `${planRoles[code]} · ${label(code)}` : label(code));
  const planSession = documentPlan?.session as Record<string, unknown> | undefined;
  const startOf = (plan: Record<string, unknown> | null | undefined) => {
    const codes = plan?.sequence_codes;
    if (Array.isArray(codes) && codes.length) return Number(codes[0]);
    return Number(planSession?.start_compound ?? startCode);
  };
  const planStart = startOf(recommended);
  const referenceStints = recommended ? stintsOf(planStart, referenceStops, totalLaps, describe) : [];
  const rightStints = recommended ? stintsOf(planStart, rightTab === "custom" ? custom : gameStops, totalLaps, describe) : [];
  const rightDelta: PanelDelta =
    rightTab === "custom" && pending
      ? { kind: "pending" }
      : rightEval && rightEval.verdict
        ? { kind: "result", verdict: String(rightEval.verdict), deltaMs: Number(rightEval.delta_ms) }
        : {
            kind: "none",
            detail: rightTab === "game" ? "Press Compare with our model" : error ? "This plan could not be priced" : undefined,
          };
  const savedRef = useRef<HTMLElement | null>(null);

  return (
    <AppShell
      view="strategy"
      subtitle="Strategy"
      strip={[
        { k: "Circuit", v: circuit?.name || "—" },
        { k: "Distance", v: distance === "custom" ? customLaps : distance },
        { k: "Start", v: setupRoles[startCode] ? `${setupRoles[startCode]} · ${label(startCode)}` : label(startCode) },
      ]}
    >
      <div className="strat">
        <header className="strat-bar">
          <div className="strat-modes" role="tablist">
            <button type="button" className={mode === "offline" ? "on" : ""} onClick={() => setMode("offline")}>Offline</button>
            <button type="button" className={mode === "live" ? "on" : ""} onClick={() => setMode("live")}>Live</button>
          </div>
          {mode === "offline" ? (
            <>
              <label>Circuit
                <select value={trackId} onChange={(event) => { setTrackId(Number(event.target.value)); setDocumentPlan(null); setEvaluation(null); }}>
                  {circuits.map((item) => (
                    <option key={item.track_id} value={item.track_id}>
                      {item.name}{item.distance_known ? "" : " · custom laps"}
                    </option>
                  ))}
                </select>
              </label>
              <label>Distance
                <select value={distance} onChange={(event) => { setDistance(event.target.value); setDocumentPlan(null); setEvaluation(null); }}>
                  <option value="25%" disabled={!circuit?.distance_known}>25%{circuit?.presets?.["25%"] ? ` · ${circuit.presets["25%"].laps}` : ""}</option>
                  <option value="50%" disabled={!circuit?.distance_known}>50%{circuit?.presets?.["50%"] ? ` · ${circuit.presets["50%"].laps}` : ""}</option>
                  <option value="100%" disabled={!circuit?.distance_known}>100%{circuit?.presets?.["100%"] ? ` · ${circuit.presets["100%"].laps}` : ""}</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              {distance === "custom" ? (
                <label>Laps<input value={customLaps} onChange={(event) => setCustomLaps(event.target.value)} /></label>
              ) : null}
              <label>Start
                <select value={startCode} onChange={(event) => { setStartCode(Number(event.target.value)); setDocumentPlan(null); setEvaluation(null); }}>
                  {families.map((family) => <option key={family.role} value={family.code}>{family.role} · {label(family.code)}</option>)}
                </select>
              </label>
            </>
          ) : (
            <p className="strat-live">{String((liveInfo?.live as Record<string, unknown> | undefined)?.reason || operational.plan || "Waiting for a current session.")}</p>
          )}
          <button type="button" className="strat-saved-jump" onClick={() => savedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            Saved <b>{saved.length}</b>
          </button>
          <button className="strat-go" type="button" disabled={busy} onClick={() => (mode === "live" ? optimizeLive() : optimize())}>
            {busy ? "Optimizing" : "Optimize strategy"}
          </button>
        </header>
        <div className="strat-assumptions">
          <span>{allocationLine}</span>
          {circuit && !circuit.in_prior ? <span>No same-circuit history in the current model prior.</span> : null}
          {presetNote ? <span>{presetNote}</span> : null}
          {mode === "live" ? <span>Phase 5 plan: {String(operational.plan || "none")}. This screen does not change that call.</span> : null}
          <button type="button" className="strat-link" onClick={() => setAdvanced((open) => !open)}>{advanced ? "Hide setup" : "Tyre sets and pit loss"}</button>
        </div>
        {advanced ? (
          <section className="strat-advanced">
            {families.map((family, index) => (
              <div key={family.role}>
                <span className={`strat-pill strat-pill--${family.role.toLowerCase()}`}>{family.role}</span>
                <label>Compound
                  <select value={family.code} onChange={(event) => {
                    const next = families.slice();
                    next[index] = { ...family, code: Number(event.target.value) };
                    setFamilies(next);
                    setAllocationTouched(true);
                    setDocumentPlan(null);
                    setEvaluation(null);
                  }}>
                    {Object.entries(CODES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </label>
                <label>Sets
                  <input type="number" min={family.code === startCode ? 1 : 0} max={6} value={family.count} onChange={(event) => {
                    const next = families.slice();
                    next[index] = { ...family, count: Number(event.target.value) };
                    setFamilies(next);
                    setAllocationTouched(true);
                    setDocumentPlan(null);
                    setEvaluation(null);
                  }} />
                </label>
              </div>
            ))}
            <label>Pit loss ms
              <input value={pitLoss} placeholder="Fixed default" onChange={(event) => setPitLoss(event.target.value)} />
            </label>
            <p>Weather is dry green flag. Wet and safety-car pace are not in this model. Counts include the set fitted at the start.</p>
          </section>
        ) : null}
        {error ? <p className="strat-error">{error}</p> : null}

        <section className="strat-stage">
          <ComparisonPanel
            tone="ref"
            head={
              <>
                <small className="cmp-kicker">Model optimum</small>
                <h2 className="cmp-name">{recommended ? "Optimized strategy" : "No plan yet"}</h2>
              </>
            }
            stints={referenceStints}
            total={totalLaps}
            delta={recommended ? { kind: "baseline" } : undefined}
            empty={<div className="strat-empty">Select a circuit and distance, then optimize. The chart uses the model’s wear and slope, not a sample trace.</div>}
          >
            <TyreChart points={profiles.reference} total={totalLaps} penaltyScale={penaltyScale} pitLaps={referenceStops.map((stop) => stop.lap)} colorOf={colorOf} nameOf={nameOf} />
          </ComparisonPanel>

          <ComparisonPanel
            tone={rightTab}
            head={
              <>
                <div className="strat-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected={rightTab === "custom"} className={rightTab === "custom" ? "on" : ""} onClick={() => setRightTab("custom")}>Custom strategy</button>
                  <button type="button" role="tab" aria-selected={rightTab === "game"} className={rightTab === "game" ? "on" : ""} onClick={() => setRightTab("game")}>F1 26 game</button>
                </div>
                <h2 className="cmp-name">{rightTab === "custom" ? "Your edit" : gameName || "F1 26 strategy"}</h2>
              </>
            }
            stints={rightStints}
            total={totalLaps}
            delta={recommended ? rightDelta : undefined}
            empty={<div className="strat-empty">The editable chart appears beside the optimized plan.</div>}
          >
            {rightTab === "custom" ? (
              <>
                <div className="tyre-wrap" ref={trackRef}>
                  <TyreChart points={profiles.custom} total={totalLaps} penaltyScale={penaltyScale} pitLaps={custom.map((stop) => stop.lap)} colorOf={colorOf} nameOf={nameOf} />
                  {custom.map((stop, index) => (
                    <button
                      key={`${index}-${stop.compound}`}
                      type="button"
                      className="strat-marker"
                      style={{ left: chartMarkerLeft(stop.lap, totalLaps) }}
                      onPointerDown={(event) => {
                        dragging.current = true;
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => { if (dragging.current) onDrag(index, event); }}
                      onPointerUp={() => {
                        dragging.current = false;
                        updateCustom(customRef.current, true);
                      }}
                    >L{custom[index]?.lap}</button>
                  ))}
                </div>
                <div className="strat-editor">
                  {custom.map((stop, index) => (
                    <div key={index} className="strat-editor-row" style={{ "--c": colorOf(stop.compound) } as CSSProperties}>
                      <span className="strat-editor-n">Stop {index + 1}</span>
                      <label>Lap
                        <input type="number" min={minStint} max={Math.max(minStint, totalLaps - minStint)} value={stop.lap} onChange={(event) => movePit(index, Number(event.target.value), true)} />
                      </label>
                      <label>Next
                        <select value={stop.compound} onChange={(event) => {
                          const next = custom.map((item) => ({ ...item }));
                          next[index] = { ...stop, compound: Number(event.target.value) };
                          updateCustom(next, true);
                        }}>
                          {compounds.map((code) => <option key={code} value={code}>{nameOf(code)}</option>)}
                        </select>
                      </label>
                      <button type="button" onClick={() => removeStop(index)}>Remove</button>
                    </div>
                  ))}
                  <div className="strat-editor-actions">
                    <button type="button" onClick={addStop}>Add stop</button>
                    <button type="button" onClick={() => updateCustom(referenceStops, true)}>Reset</button>
                  </div>
                </div>
              </>
            ) : (
              <div className="strat-game">
                <TyreChart points={gameProfile} total={totalLaps} penaltyScale={penaltyScale} pitLaps={gameStops.map((stop) => stop.lap)} colorOf={colorOf} nameOf={nameOf} />
                <p className="strat-kicker">F1 26 game strategy — manually entered</p>
                <div className="strat-game-meta">
                  <label>Name<input value={gameName} onChange={(event) => setGameName(event.target.value)} /></label>
                  <label>Game-reported duration<input value={gameReported} placeholder="Shown only. Not used by our model." onChange={(event) => setGameReported(event.target.value)} /></label>
                </div>
                {gameStops.map((stop, index) => (
                  <div key={index} className="strat-game-row" style={{ "--c": colorOf(stop.compound) } as CSSProperties}>
                    <span className="strat-editor-n">Stop {index + 1}</span>
                    <input type="number" value={stop.lap} onChange={(event) => {
                      const next = gameStops.map((item) => ({ ...item }));
                      next[index] = { ...stop, lap: Number(event.target.value) };
                      setGameStops(next);
                      setGameEval(null);
                    }} />
                    <select value={stop.compound} onChange={(event) => {
                      const next = gameStops.map((item) => ({ ...item }));
                      next[index] = { ...stop, compound: Number(event.target.value) };
                      setGameStops(next);
                      setGameEval(null);
                    }}>
                      {compounds.map((code) => <option key={code} value={code}>{nameOf(code)}</option>)}
                    </select>
                    <button type="button" onClick={() => { setGameStops(gameStops.filter((_, item) => item !== index)); setGameEval(null); }}>Remove</button>
                  </div>
                ))}
                <div className="strat-editor-actions">
                  <button type="button" onClick={() => setGameStops([...gameStops, { lap: Math.min(totalLaps - minStint, (gameStops.at(-1)?.lap || minStint) + minStint), compound: compounds[0] || startCode }])}>Add stop</button>
                  <button type="button" className="strat-go" onClick={() => {
                    setGameEval(null);
                    evaluateStrategy({ optimized: documentPlan, stops: gameStops, reference: referenceStops })
                      .then(setGameEval)
                      .catch((err: Error) => setError(err.message));
                  }}>Compare with our model</button>
                </div>
                {gameReported ? <p>F1 26 reported time, not used: {gameReported}</p> : null}
              </div>
            )}
          </ComparisonPanel>
        </section>
        {documentPlan ? <p className="strat-note">{String(evaluation?.profile_note || documentPlan.operational_note || "")} {String(evaluation?.clock_note || "")}</p> : null}

        {recommended ? (
          <section className="strat-alts-wrap">
            <h3 className="strat-h">Alternatives <small>Relative cost vs optimized · click one to load it into Custom</small></h3>
            <div className="strat-alts">
              {[recommended, ...alternatives].filter(Boolean).map((plan, index) => {
                const stops = stopsFromPlan(plan || undefined);
                const relative = Number(plan?.relative_ms);
                return (
                  <button
                    key={index}
                    type="button"
                    className={index === 0 ? "is-ref" : ""}
                    onClick={() => {
                      if (!plan) return;
                      setRightTab("custom");
                      updateCustom(stops, true);
                    }}
                  >
                    <span className="strat-alt-head">
                      <b>{stops.length === 0 ? "No stop" : `${stops.length} ${stops.length === 1 ? "stop" : "stops"}`}</b>
                      <strong className={index === 0 ? "" : relative > 0 ? "is-slower" : relative < 0 ? "is-faster" : ""}>
                        {index === 0 ? "Optimized" : Number.isFinite(relative) ? seconds(relative) : "—"}
                      </strong>
                    </span>
                    <StrategySequence stints={stintsOf(startOf(plan), stops, totalLaps, describe)} total={totalLaps} compact />
                    <span>{stops.length ? `Pit laps ${stops.map((stop) => stop.lap).join(" / ")}` : "Start to flag"}</span>
                  </button>
                );
              })}
            </div>
            {Object.entries(reasons).filter(([, reason]) => reason).map(([count, reason]) => (
              <p key={count} className="strat-skip">{count} stops excluded. {reason}</p>
            ))}
          </section>
        ) : null}

        <section className="strat-lower">
          <details className="strat-evidence">
            <summary>Model evidence <small>{String(historical.model_version || "")}</small></summary>
            <dl>
              <div><dt>Sessions in this prior</dt><dd>{String(historical.sessions ?? "—")}</dd></div>
              <div><dt>Stints</dt><dd>{String(historical.stints ?? "—")}</dd></div>
              <div><dt>Wear laps</dt><dd>{String(historical.wear_laps ?? "—")}</dd></div>
              <div><dt>This circuit</dt><dd>{historical.selected_track_in_prior == null ? "—" : historical.selected_track_in_prior ? "In the prior" : "No same-circuit history in the current model prior."}</dd></div>
              <div><dt>Model</dt><dd>{String(historical.model_version || "—")}</dd></div>
              <div><dt>Original plans</dt><dd>{String(historical.initial_strategies || "unavailable")}</dd></div>
            </dl>
            <p>{String(historical.note || "")}</p>
            {warnings.map((warning) => <p key={warning}>{warning}</p>)}
          </details>
          <article className="strat-saved" ref={savedRef}>
            <h2>Saved strategies <small>{saved.length}</small></h2>
            <div className="strat-save">
              <input value={saveName} onChange={(event) => setSaveName(event.target.value)} />
              <button type="button" disabled={!documentPlan} onClick={async () => {
                if (!documentPlan) return;
                await saveStrategyPlan({ name: saveName, config: documentPlan.config, optimized: documentPlan, custom: { stops: custom } });
                refreshSaved();
              }}>Save</button>
            </div>
            {compatibility ? <p>Live check: {String(compatibility.status)}. {Array.isArray(compatibility.reasons) ? compatibility.reasons.join(", ") : ""}</p> : null}
            <ul>
              {saved.map((item) => (
                  <li key={String(item.id)}>
                    <button type="button" onClick={() => openSaved(String(item.id))}>{String(item.name)}</button>
                    <span>{String(item.track_name || "")} · {String(item.total_laps || "")} laps · {item.stops != null ? `${item.stops} stops` : ""}</span>
                    <span>{Array.isArray(item.sequence) ? item.sequence.join(" → ") : ""}</span>
                    <span>{Array.isArray(item.pit_laps) ? item.pit_laps.join(" / ") : ""}</span>
                    <span>{String(item.created_utc || "")}{item.model_version ? ` · ${item.model_version}` : ""}</span>
                    <span>
                      <button type="button" onClick={async () => { const name = window.prompt("Name", String(item.name || "")); if (name) { await renameStrategy(String(item.id), name); refreshSaved(); } }}>Rename</button>
                      <button type="button" onClick={async () => { await copyStrategy(String(item.id)); refreshSaved(); }}>Copy</button>
                      <button type="button" onClick={async () => { await recalculateStrategy(String(item.id)); refreshSaved(); }}>Recalculate</button>
                      <button type="button" onClick={async () => { if (window.confirm("Delete this saved strategy?")) { await deleteStrategy(String(item.id)); refreshSaved(); } }}>Delete</button>
                    </span>
                  </li>
              ))}
            </ul>
          </article>
        </section>
      </div>
    </AppShell>
  );
}
