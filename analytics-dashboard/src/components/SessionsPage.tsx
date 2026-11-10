import { useState } from "react";
import { deleteSession } from "../api/client";
import { useSessionList } from "../hooks/useSessionAnalytics";
import { formatSessionDate, sessionListLabel } from "../util/format";
import { AppShell } from "./AppShell";
import { Panel } from "./Panel";

export function SessionsPage() {
  const { sessions, loading, error, reload } = useSessionList();
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function onDelete(sessionUid: string, label: string) {
    const ok = window.confirm(
      `Delete this session and all its telemetry?\n\n${label}\n\nThis cannot be undone.`,
    );
    if (!ok) return;
    setActionError(null);
    setBusyUid(sessionUid);
    try {
      await deleteSession(sessionUid);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusyUid(null);
    }
  }

  const tracks = new Set(sessions.map((s) => s.track_name).filter(Boolean));
  const samples = sessions.reduce((n, s) => n + (s.sample_count || 0), 0);

  return (
    <AppShell
      view="sessions"
      subtitle="Stored sessions"
      strip={[
        { k: "Sessions", v: loading ? "…" : sessions.length, mono: true },
        { k: "Circuits", v: loading ? "…" : tracks.size, mono: true },
        { k: "Samples", v: loading ? "…" : samples.toLocaleString(), mono: true },
      ]}
    >
      {loading && <div className="banner">Loading sessions…</div>}
      {error && (
        <div className="banner banner--bad">
          {error}
          <button type="button" className="pill-btn" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      )}
      {actionError && <div className="banner banner--bad">{actionError}</div>}
      {!loading && !error && sessions.length === 0 && (
        <div className="empty-state">
          <span className="empty-f1" />
          <h2>No sessions yet</h2>
          <p>Drive a session with the backend running and it will show up here.</p>
        </div>
      )}

      {sessions.length > 0 && (
        <Panel
          title="Stored sessions"
          tag={<span className="panel-tag">{sessions.length} in database</span>}
          hint="Delete removes the session and every telemetry row attached to it."
        >
          <ol className="session-list">
            {sessions.map((s, i) => {
              const label = sessionListLabel(s);
              return (
                <li key={s.session_uid} className="session-row">
                  <span className="session-row__idx mono">{String(i + 1).padStart(2, "0")}</span>
                  <div className="session-row__main">
                    <span className="session-row__track">{s.track_name || "Unknown track"}</span>
                    <span className="session-row__meta">
                      {s.session_type_name && s.session_type_name !== "Unknown" ? `${s.session_type_name} · ` : ""}
                      {formatSessionDate(s.first_seen_at)}
                    </span>
                  </div>
                  <span className="session-row__samples mono">{s.sample_count.toLocaleString()} samples</span>
                  {s.status ? <span className={`status-tag status-tag--${s.status}`}>{s.status}</span> : <span className="status-tag status-tag--none" />}
                  <div className="session-row__actions">
                    <a className="pill-btn" href={`#charts/${s.session_uid}`}>
                      Open charts
                    </a>
                    <button
                      type="button"
                      className="danger-btn"
                      disabled={busyUid === s.session_uid}
                      onClick={() => void onDelete(s.session_uid, label)}
                    >
                      {busyUid === s.session_uid ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>
      )}
    </AppShell>
  );
}
