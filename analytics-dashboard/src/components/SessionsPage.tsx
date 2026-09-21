import { useState } from "react";
import { deleteSession } from "../api/client";
import { useSessionList } from "../hooks/useSessionAnalytics";
import { formatSessionDate, sessionListLabel } from "../util/format";
import { ViewNav } from "./ViewNav";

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

  return (
    <div className="analytics-shell">
      <aside className="analytics-sidebar">
        <div>
          <h1>Sessions</h1>
          <p className="muted">Stored races. Delete removes that session and every telemetry row attached to it.</p>
        </div>
        <ViewNav current="sessions" />
        <a className="live-link" href="/">
          ← Live telemetry
        </a>
      </aside>

      <main className="analytics-main">
        {loading && <div className="loading-banner">Loading sessions…</div>}
        {error && <div className="error-banner">{error}</div>}
        {actionError && <div className="error-banner">{actionError}</div>}
        {!loading && !error && sessions.length === 0 && (
          <div className="loading-banner">No sessions stored yet.</div>
        )}
        {sessions.length > 0 && (
          <section className="section">
            <h2>Stored sessions</h2>
            <p className="sub">{sessions.length} session{sessions.length === 1 ? "" : "s"} in the database.</p>
            <ul className="session-list">
              {sessions.map((s) => {
                const label = sessionListLabel(s);
                return (
                  <li key={s.session_uid} className="session-row">
                    <div>
                      <div className="session-row__title">{label}</div>
                      <div className="muted">
                        {s.sample_count.toLocaleString()} samples
                        {s.status ? ` · ${s.status}` : ""}
                        {s.first_seen_at ? ` · ${formatSessionDate(s.first_seen_at)}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="danger-btn"
                      disabled={busyUid === s.session_uid}
                      onClick={() => void onDelete(s.session_uid, label)}
                    >
                      {busyUid === s.session_uid ? "Deleting…" : "Delete"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
