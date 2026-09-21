import type { SessionEvent } from "../types";
import { Panel } from "./Panel";

const ICONS: Record<SessionEvent["kind"], string> = {
  sc: "SC",
  vsc: "VSC",
  off: "OFF",
  penalty: "PEN",
  retire: "OUT",
  start: "GO",
  flag: "FLG",
  pit: "PIT",
};

export function SessionEvents({ events, demo }: { events: SessionEvent[]; demo?: boolean }) {
  return (
    <Panel title="Session events" origin={demo ? "demo" : "live"} className="figma-events-panel">
      <ol className="figma-events">
        {events.map((e, i) => (
          <li key={`${e.lap}-${e.label}-${i}`} className={`figma-events__item figma-events__item--${e.kind}`}>
            <span>{ICONS[e.kind]}</span>
            <div>
              <strong>Lap {e.lap}</strong>
              <em>{e.label}</em>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
