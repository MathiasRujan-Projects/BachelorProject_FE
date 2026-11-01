import { useMemo, useState } from "react";
import { useSessionList } from "../hooks/useSessionAnalytics";
import { useCorpusMlReadiness, useSessionMlReadiness } from "../hooks/useMlReadiness";
import type { ReadinessCheck, ReadinessStatus, SessionListItem } from "../types";
import { formatSessionDate, sessionListLabel } from "../util/format";
import { AppShell } from "./AppShell";
import { Panel, SectionHead, Stat } from "./Panel";
import { WeatherSummary } from "./WeatherSummary";

function Badge({ status }: { status: ReadinessStatus }) {
  return <span className={`ready-badge ready-badge--${status}`}>{status}</span>;
}

function CheckList({ checks }: { checks: ReadinessCheck[] }) {
  return (
    <ul className="ready-list">
      {checks.map((c) => (
        <li key={c.id} className={`ready-item ready-item--${c.status}`}>
          <div className="ready-item__top">
            <Badge status={c.status} />
            <strong>{c.label}</strong>
          </div>
          <p className="ready-item__detail">{c.detail}</p>
          <p className="ready-item__why">{c.model_relevance}</p>
        </li>
      ))}
    </ul>
  );
}

export function MlReadinessPage() {
  const { sessions, loading: loadingList, error: listError, reload } = useSessionList();
  const { data: corpus, loading: loadingCorpus, error: corpusError } = useCorpusMlReadiness();
  const [sessionUid, setSessionUid] = useState<string | null>(null);
  const { data, loading, error } = useSessionMlReadiness(sessionUid);

  const listed: SessionListItem[] = corpus?.sessions?.length ? corpus.sessions : sessions;
  const selected = listed.find((s) => s.session_uid === sessionUid);

  const durationMin = useMemo(() => {
    if (!data) return null;
    return (data.metrics.duration_s / 60).toFixed(1);
  }, [data]);

  const controls = (
    <>
      <label className="field">
        <span>Session</span>
        <select className="input" value={sessionUid ?? ""} onChange={(e) => setSessionUid(e.target.value || null)}>
          <option value="">— Score a session —</option>
          {listed.map((s) => (
            <option key={s.session_uid} value={s.session_uid}>
              {sessionListLabel(s)}
            </option>
          ))}
        </select>
      </label>
      <p className="control-note">
        Checks whether stored telemetry is complete enough to build lap-level training rows. It does not prove the model
        will be accurate.
      </p>
      <div className="control-status">
        {loadingList || loadingCorpus ? <span className="status-pill">Loading sessions…</span> : null}
        {sessionUid && loading ? <span className="status-pill status-pill--busy">Scoring session…</span> : null}
        {listError || corpusError ? (
          <span className="status-pill status-pill--bad">
            {listError || corpusError}
            <button type="button" onClick={() => void reload()}>
              Retry
            </button>
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <AppShell
      view="ml"
      subtitle="ML readiness"
      strip={[
        { k: "Corpus", v: corpus ? <Badge status={corpus.overall} /> : "—" },
        { k: "Sessions", v: corpus?.session_count ?? "—", mono: true },
        { k: "Circuits", v: corpus ? `${corpus.track_count} / ${corpus.target_tracks}` : "—", mono: true },
        { k: "Timed laps", v: corpus?.timed_laps ?? "—", mono: true },
      ]}
      controls={controls}
    >
      <div className="grid grid--ml">
        {corpus && (
          <div>
            <SectionHead id="corpus" title="Corpus coverage" sub="Every session in the database, not just the one you pick." />
            <div className={`ready-headline ready-headline--${corpus.overall}`}>
              <Badge status={corpus.overall} />
              <span>{corpus.headline}</span>
            </div>
            <div className="stats stats--panel">
              <Stat label="Sessions" value={corpus.session_count} />
              <Stat label="Circuits" value={`${corpus.track_count} / ${corpus.target_tracks}`} />
              <Stat label="Timed laps" value={corpus.timed_laps} />
              <Stat label="Sessions with a pit" value={corpus.sessions_with_pits} />
            </div>
            <CheckList checks={corpus.checks} />
            {corpus.tracks.length > 0 && (
              <Panel title="Circuits collected" tag={<span className="panel-tag">{corpus.tracks.length}</span>}>
                <ul className="track-coverage">
                  {corpus.tracks.map((t) => (
                    <li key={t.track_id}>
                      <span>{t.track_name}</span>
                      <span className="mono muted">
                        {t.session_count} session{t.session_count === 1 ? "" : "s"}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        )}

        <div>
          <SectionHead
            id="session-ready"
            title="This session"
            sub={
              data
                ? `${data.track_name}${data.session_type_name ? ` · ${data.session_type_name}` : ""} · ${formatSessionDate(
                    data.first_seen_at ?? selected?.first_seen_at,
                  )}`
                : "Pick a session above to score its telemetry for training."
            }
          />
          {sessionUid && error && <div className="banner banner--bad">{error}</div>}
          {!data && !(sessionUid && error) && (
            <div className="empty-state empty-state--small">
              <span className="empty-f1" />
              <p>{sessionUid && loading ? "Scoring session…" : "No session selected."}</p>
            </div>
          )}
          {data && (
            <>
              <div className={`ready-headline ready-headline--${data.overall}`}>
                <Badge status={data.overall} />
                <span>{data.headline}</span>
              </div>
              <div className="stats stats--panel">
                <Stat label="Duration" value={`${durationMin} min`} />
                <Stat label="Sample rate" value={`${data.metrics.sample_hz} Hz`} />
                <Stat
                  label="Timed laps"
                  value={`${data.metrics.timed_laps}${
                    data.metrics.total_laps_configured ? ` / ${data.metrics.total_laps_configured}` : ""
                  }`}
                />
                <Stat label="Pit stops" value={data.metrics.pit_stops} />
                <Stat label="Max tyre age" value={`${data.metrics.max_tyre_age_laps} laps`} />
                <Stat
                  label="Compounds"
                  value={data.metrics.compounds.length ? data.metrics.compounds.join(", ") : "—"}
                  mono={false}
                />
                <Stat label="Wear Δ" value={data.metrics.wear_delta_pct != null ? `${data.metrics.wear_delta_pct}%` : "—"} />
                <Stat label="Fuel used" value={data.metrics.fuel_used_kg != null ? `${data.metrics.fuel_used_kg} kg` : "—"} />
                <WeatherSummary weather={Number(data.metrics.weather ?? 0)} timeline={data.metrics.weather_timeline} />
              </div>
              <CheckList checks={data.checks} />
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
