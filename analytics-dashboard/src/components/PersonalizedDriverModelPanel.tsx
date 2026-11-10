import { useMemo, useState } from "react";
import { usePersonalizedDriverModels } from "../hooks/usePersonalizedDriverModels";
import type { DnaEligibleRace, PdmModel } from "../types";
import { formatSessionDate } from "../util/format";
import { Panel, SectionHead, Stat } from "./Panel";

function fmt(v: number | null | undefined, digits = 1, unit = ""): string {
  if (v == null || Number.isNaN(v)) return "—";
  return `${v.toFixed(digits)}${unit}`;
}

function ident(ok?: boolean): string {
  return ok ? "identifiable" : "not identifiable";
}

function ParamCard({ model, title }: { model: PdmModel; title: string }) {
  const p = model.parameters;
  return (
    <Panel title={title} tag={<span className="panel-tag">{model.quality?.overall ?? "—"}</span>}>
      <p className="profile-copy mono">{model.model_id}</p>
      <div className="stats stats--panel">
        <Stat label="Slope prior" value={fmt(p?.slope_fallback_ms, 1, " ms/lap")} />
        <Stat label="Wear prior" value={fmt(p?.wear_fallback_pct, 2, " %/lap")} />
        <Stat label="Fuel prior" value={fmt(p?.fuel_rate_kg, 2, " kg/lap")} />
        <Stat label="Residual MAD" value={fmt(p?.residual_mad_ms, 0, " ms")} />
      </div>
      <p className="panel-hint">
        Slope {ident(p?.slope_identifiable)} ({p?.slope_n_stints ?? 0} stints). Wear {ident(p?.wear_identifiable)} (
        {p?.wear_n_laps ?? 0} laps). Fuel {ident(p?.fuel_identifiable)} ({p?.fuel_n_laps ?? 0} laps). Residual MAD is
        diagnostic only.
      </p>
      <p className="panel-hint">
        Compounds: {p?.coverage?.compounds?.join(", ") || "—"}. Tracks: {p?.train_tracks?.join(", ") || "—"}.
      </p>
      <p className="panel-hint">Races: {model.n_races ?? "—"}. Fingerprint {model.data_fingerprint?.slice(0, 12) ?? "—"}…</p>
    </Panel>
  );
}

export function PersonalizedDriverModelPanel({
  selectedUids,
  races,
}: {
  selectedUids: string[];
  races: DnaEligibleRace[];
}) {
  const pdm = usePersonalizedDriverModels();
  const [compareId, setCompareId] = useState("");
  const [traceUid, setTraceUid] = useState("");

  const canCalibrate = selectedUids.length >= 5 && selectedUids.length <= 7 && !pdm.calibrating;
  const models = pdm.registry?.models ?? [];
  const selectedId = pdm.selected?.selected_model_id ?? null;
  const activation = pdm.registry?.activation ?? pdm.selected?.activation;

  const selectedRaces = useMemo(
    () => races.filter((r) => selectedUids.includes(r.session_uid)),
    [races, selectedUids],
  );

  return (
    <>
      <SectionHead
        id="pdm"
        title="Personalized Driver Model"
        sub="Phase 5 historical priors from your selected races. Descriptive Driver DNA is separate and is not used as a multiplier."
      />

      <div className="banner banner--warn pdm-banner">
        Live BOX activation is blocked. Selecting a model only enables offline/shadow evaluation. The live engineer
        keeps the standard Phase 5 corpus prior until an independent test says otherwise.
      </div>

      {pdm.loading ? <p className="panel-hint">Loading saved models…</p> : null}
      {pdm.error ? (
        <div className="banner banner--bad">
          {pdm.error}
          <button type="button" className="pill-btn" onClick={() => void pdm.reload()}>
            Retry
          </button>
        </div>
      ) : null}
      {pdm.status ? <div className="banner">{pdm.status}</div> : null}

      <div className="stats stats--panel">
        <Stat label="Shadow source" value={pdm.selected?.prior_source === "personalized_driver_model" ? "Selected PDM" : "Phase 5 corpus"} mono={false} />
        <Stat label="Saved models" value={models.length} />
        <Stat label="Selected races" value={selectedUids.length} />
        <Stat
          label="Live activation"
          value="Blocked"
          tone="warn"
          mono={false}
        />
      </div>

      <div className="grid grid--ml">
        <Panel
          title="Calibrate from selected races"
          hint="Uses the same 5–7 eligible real races as the list below. Writes a new versioned model. Does not overwrite previous versions."
        >
          <ol className="pdm-race-preview">
            {selectedRaces.map((r) => (
              <li key={r.session_uid}>
                <strong>{r.track}</strong>
                <span className="muted">
                  {formatSessionDate(r.first_seen_at)} · {r.n_green_laps} green
                </span>
              </li>
            ))}
          </ol>
          {selectedRaces.length === 0 ? <p className="panel-hint">Select 5–7 eligible races in the list below.</p> : null}
          <div className="profile-actions">
            <button
              type="button"
              className="pill-btn pill-btn--on"
              disabled={!canCalibrate}
              onClick={() => void pdm.calibrate(selectedUids)}
            >
              {pdm.calibrating ? "Calibrating…" : "Calibrate Personalized Driver Model"}
            </button>
            <span className="muted">
              {selectedUids.length < 5
                ? `Need ${5 - selectedUids.length} more race${5 - selectedUids.length === 1 ? "" : "s"}.`
                : selectedUids.length > 7
                  ? "At most seven races."
                  : `${selectedUids.length} races ready.`}
            </span>
          </div>
        </Panel>

        <Panel
          title="Live activation"
          tag={<span className="panel-tag">shadow only</span>}
          hint={activation?.reason}
        >
          <p className="profile-copy">
            Activation eligibility is not met. Phase 7.2/7.3 did not beat Phase 5 on MAE, and this corpus is still
            exploratory.
          </p>
          {selectedId ? (
            <button type="button" className="pill-btn" onClick={() => void pdm.tryActivate(selectedId)}>
              Request live activation
            </button>
          ) : (
            <p className="panel-hint">Select a model for shadow evaluation first.</p>
          )}
          {pdm.activationMsg ? <p className="panel-note">{pdm.activationMsg}</p> : null}
        </Panel>
      </div>

      <Panel
        title="Saved models"
        tag={<span className="panel-tag">{models.length}</span>}
        hint="Inspect parameters, compare two versions, or select one for shadow evaluation."
      >
        {models.length === 0 && !pdm.loading ? <p className="panel-hint">No calibrated models yet.</p> : null}
        <ol className="session-list">
          {models.map((m, i) => {
            const on = selectedId === m.model_id;
            const inspecting = pdm.detail?.model_id === m.model_id;
            return (
              <li key={m.model_id} className={`session-row${on ? " session-row--on" : ""}`}>
                <span className="session-row__idx mono">{String(i + 1).padStart(2, "0")}</span>
                <div className="session-row__main">
                  <span className="session-row__track">{m.label || "Personalized Driver Model"}</span>
                  <span className="session-row__meta">
                    {m.n_races} races · {(m.tracks || []).join(", ") || "—"} · {m.created_utc ? formatSessionDate(m.created_utc) : "—"}
                  </span>
                </div>
                <span className="session-row__samples mono">{m.model_id.slice(-8)}</span>
                <span className={`status-tag status-tag--${m.quality || "warn"}`}>{on ? "shadow" : m.quality || "saved"}</span>
                <div className="session-row__actions pdm-actions">
                  <button type="button" className={`pill-btn${inspecting ? " pill-btn--on" : ""}`} onClick={() => void pdm.inspect(m.model_id)}>
                    Inspect
                  </button>
                  <button type="button" className={`pill-btn${on ? " pill-btn--on" : ""}`} onClick={() => void pdm.select(m.model_id)}>
                    {on ? "Selected" : "Select shadow"}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="profile-actions">
          <button type="button" className="pill-btn" onClick={() => void pdm.restorePhase5()}>
            Restore Phase 5 prior source
          </button>
        </div>
      </Panel>

      {pdm.detail ? (
        <div className="grid grid--ml">
          <ParamCard model={pdm.detail} title="Inspected parameters" />
          <Panel title="Compare versions" hint="Pick a second saved model. Differences mean the calibration set moved the Phase 5 prior, not that accuracy improved.">
            <label className="field field--stack">
              <span>Other model</span>
              <select
                className="input"
                value={compareId}
                onChange={(e) => {
                  setCompareId(e.target.value);
                  if (e.target.value) void pdm.inspectCompare(e.target.value);
                }}
              >
                <option value="">Choose…</option>
                {models
                  .filter((m) => m.model_id !== pdm.detail?.model_id)
                  .map((m) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.label} · {m.model_id.slice(-8)}
                    </option>
                  ))}
              </select>
            </label>
            {pdm.compare ? (
              <div className="pdm-compare">
                <p>
                  Slope {fmt(pdm.detail.parameters?.slope_fallback_ms)} vs {fmt(pdm.compare.parameters?.slope_fallback_ms)}{" "}
                  ms/lap
                </p>
                <p>
                  Wear {fmt(pdm.detail.parameters?.wear_fallback_pct, 2)} vs {fmt(pdm.compare.parameters?.wear_fallback_pct, 2)}{" "}
                  %/lap
                </p>
                <p>
                  Fuel {fmt(pdm.detail.parameters?.fuel_rate_kg, 2)} vs {fmt(pdm.compare.parameters?.fuel_rate_kg, 2)} kg/lap
                </p>
              </div>
            ) : null}
          </Panel>
        </div>
      ) : null}

      {pdm.detail ? (
        <Panel
          title="Live adaptation trace"
          hint="Phase 5 blend on one of the calibration races. Historical prior weight is 8 laps; live OLS weight grows with clean stint laps."
        >
          <label className="field field--stack">
            <span>Session</span>
            <select
              className="input"
              value={traceUid}
              onChange={(e) => {
                setTraceUid(e.target.value);
                if (e.target.value && pdm.detail) void pdm.loadTraces(pdm.detail.model_id, e.target.value);
              }}
            >
              <option value="">Choose a calibration race…</option>
              {(pdm.detail.session_uids || []).map((uid) => {
                const race = races.find((r) => r.session_uid === uid);
                return (
                  <option key={uid} value={uid}>
                    {race?.track || uid.slice(-8)}
                  </option>
                );
              })}
            </select>
          </label>
          {pdm.traces.length > 0 ? (
            <div className="pdm-trace">
              {pdm.traces
                .filter((t) => t.available)
                .slice(0, 12)
                .map((t) => (
                  <p key={t.lap_number} className="profile-dim-note">
                    <strong>Lap {t.lap_number}.</strong> prior {fmt(t.historical_slope_ms)} · live{" "}
                    {fmt(t.current_stint_slope_ms)} · blended {fmt(t.effective_blended_slope_ms)} ms/lap · live weight{" "}
                    {fmt(t.slope_live_weight_laps, 0)} / 8 · wear {t.wear_source} · fuel {t.fuel_source}
                  </p>
                ))}
            </div>
          ) : (
            <p className="panel-hint">No traces loaded.</p>
          )}
        </Panel>
      ) : null}
    </>
  );
}
