import { useEffect, useState } from "react";
import { fetchRaceEngineerLive } from "../api/client";

function cell(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function RaceEngineerStatus() {
  const [row, setRow] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    const tick = () => {
      if (document.hidden) return;
      void fetchRaceEngineerLive()
        .then((next) => {
          if (!gone) {
            setRow(next);
            setError(null);
          }
        })
        .catch((e: unknown) => {
          if (!gone) setError(e instanceof Error ? e.message : "Live status unavailable");
        });
    };
    tick();
    const timer = window.setInterval(tick, 3000);
    return () => {
      gone = true;
      window.clearInterval(timer);
    };
  }, []);

  const items: [string, unknown][] = [
    ["Session", row?.session_uid],
    ["Circuit", row?.circuit],
    ["Race laps", row?.total_laps],
    ["Live lap", row?.current_lap],
    ["Completed", row?.completed_lap],
    ["Tyre", row?.tyre],
    ["Plan", row?.plan],
    ["Pit lap", row?.pit_lap],
    ["Window", row?.pit_window],
    ["Model", row?.model_version],
    ["Fresh", row?.fresh],
    ["Candidate", row?.candidate_lap],
    ["Delta s", row?.delta_s],
    ["Evaluation", row?.evaluator_status],
    ["Voice", row?.voice],
    ["Mic", row?.mic_state],
    ["Audio", row?.audio_owner],
  ];

  return (
    <div className="radio-settings">
      {error && <p className="panel-note">{error}</p>}
      <dl className="radio-devices">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="radio-label">{label}</dt>
            <dd>{cell(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="panel-hint">Last question: {cell(row?.last_question)}</p>
      <p className="panel-hint">Last answer: {cell(row?.last_answer)}</p>
      {row?.fallback ? <p className="panel-note">Fallback: {cell(row?.fallback_reason)}</p> : null}
    </div>
  );
}
