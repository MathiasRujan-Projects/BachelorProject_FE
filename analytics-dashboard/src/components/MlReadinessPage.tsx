import { useMemo, useState } from "react";
import { useSessionList } from "../hooks/useSessionAnalytics";
import { useCorpusMlReadiness, useSessionMlReadiness } from "../hooks/useMlReadiness";
import type { ReadinessCheck, ReadinessStatus, SessionListItem } from "../types";
import { formatSessionDate, sessionListLabel } from "../util/format";
import { ViewNav } from "./ViewNav";
import { WeatherSummary } from "./WeatherSummary";

function statusClass(status: ReadinessStatus): string {
  return `ready-badge ready-badge--${status}`;
}

function CheckList({ checks }: { checks: ReadinessCheck[] }) {
  return (
    <ul className="ready-list">
      {checks.map((c) => (
        <li key={c.id} className={`ready-item ready-item--${c.status}`}>
          <div className="ready-item__top">
            <span className={statusClass(c.status)}>{c.status}</span>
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

  return (
    <div className="analytics-shell">
      <aside className="analytics-sidebar">
        <div>
          <h1>ML readiness</h1>
          <p className="muted">
            Checks whether stored telemetry is complete enough to build lap-level training rows. This
            does not prove the model will be accurate.
          </p>
        </div>

        <ViewNav current="ml" />

        <div>
          <label className="muted" htmlFor="ml-sess">
            Session
          </label>
          <select
            id="ml-sess"
            className="input"
            value={sessionUid ?? ""}
            onChange={(e) => setSessionUid(e.target.value || null)}
          >
            <option value="">— Select —</option>
            {listed.map((s) => (
              <option key={s.session_uid} value={s.session_uid}>
                {sessionListLabel(s)}
              </option>
            ))}
          </select>
          {(loadingList || loadingCorpus) && <p className="muted">Loading sessions…</p>}
          {(listError || corpusError) && (
            <p className="muted" style={{ color: "#f5b7b1" }}>
              {listError || corpusError}{" "}
              <button type="button" className="retry-btn" onClick={() => void reload()}>
                Retry
              </button>
            </p>
          )}
        </div>

        <a className="live-link" href="/">
          ← Live telemetry
        </a>
      </aside>

      <main className="analytics-main">
        {corpus && (
          <section className="section" id="corpus">
            <h2>Corpus coverage</h2>
            <p className="sub">All sessions currently in the database, not just the one you select.</p>
            <div className={`ready-headline ready-headline--${corpus.overall}`}>
              <span className={statusClass(corpus.overall)}>{corpus.overall}</span>
              <span>{corpus.headline}</span>
            </div>
            <div className="summary-grid">
              <div className="summary-tile">
                <div className="k">Sessions</div>
                <div className="v">{corpus.session_count}</div>
              </div>
              <div className="summary-tile">
                <div className="k">Tracks</div>
                <div className="v">
                  {corpus.track_count} / {corpus.target_tracks}
                </div>
              </div>
              <div className="summary-tile">
                <div className="k">Timed laps</div>
                <div className="v">{corpus.timed_laps}</div>
              </div>
              <div className="summary-tile">
                <div className="k">Sessions with a pit</div>
                <div className="v">{corpus.sessions_with_pits}</div>
              </div>
            </div>
            <CheckList checks={corpus.checks} />
            {corpus.tracks.length > 0 && (
              <div className="chart-card">
                <h3>Tracks collected</h3>
                <ul className="track-coverage">
                  {corpus.tracks.map((t) => (
                    <li key={t.track_id}>
                      <span>{t.track_name}</span>
                      <span className="muted">
                        {t.session_count} session{t.session_count === 1 ? "" : "s"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {!sessionUid && (
          <div className="loading-banner">
            Select a session on the left to score its telemetry for training.
          </div>
        )}
        {sessionUid && loading && <div className="loading-banner">Scoring session…</div>}
        {sessionUid && error && <div className="error-banner">{error}</div>}

        {data && (
          <section className="section" id="session-ready">
            <h2>This session</h2>
            <p className="sub">
              {data.track_name}
              {data.session_type_name ? ` · ${data.session_type_name}` : ""}
              {` · ${formatSessionDate(data.first_seen_at ?? selected?.first_seen_at)}`}
            </p>
            <div className={`ready-headline ready-headline--${data.overall}`}>
              <span className={statusClass(data.overall)}>{data.overall}</span>
              <span>{data.headline}</span>
            </div>
            <div className="summary-grid">
              <div className="summary-tile">
                <div className="k">Duration</div>
                <div className="v">{durationMin} min</div>
              </div>
              <div className="summary-tile">
                <div className="k">Sample rate</div>
                <div className="v">{data.metrics.sample_hz} Hz</div>
              </div>
              <div className="summary-tile">
                <div className="k">Timed laps</div>
                <div className="v">
                  {data.metrics.timed_laps}
                  {data.metrics.total_laps_configured
                    ? ` / ${data.metrics.total_laps_configured}`
                    : ""}
                </div>
              </div>
              <div className="summary-tile">
                <div className="k">Pit stops</div>
                <div className="v">{data.metrics.pit_stops}</div>
              </div>
              <div className="summary-tile">
                <div className="k">Max tyre age</div>
                <div className="v">{data.metrics.max_tyre_age_laps} laps</div>
              </div>
              <div className="summary-tile">
                <div className="k">Compounds</div>
                <div className="v">
                  {data.metrics.compounds.length ? data.metrics.compounds.join(", ") : "—"}
                </div>
              </div>
              <div className="summary-tile">
                <div className="k">Wear Δ</div>
                <div className="v">
                  {data.metrics.wear_delta_pct != null ? `${data.metrics.wear_delta_pct}%` : "—"}
                </div>
              </div>
              <div className="summary-tile">
                <div className="k">Fuel used</div>
                <div className="v">
                  {data.metrics.fuel_used_kg != null ? `${data.metrics.fuel_used_kg} kg` : "—"}
                </div>
              </div>
              <WeatherSummary
                weather={Number(data.metrics.weather ?? 0)}
                timeline={data.metrics.weather_timeline}
              />
            </div>
            <CheckList checks={data.checks} />
          </section>
        )}
      </main>
    </div>
  );
}
