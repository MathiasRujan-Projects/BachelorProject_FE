import type { TSPoint } from "../types";
import { formatRaceClock } from "../util/chartTheme";
import { formatEventDuration, type ChartMarker, type ChartPeriod } from "../util/raceEvents";
import { EVENT_COLORS, EVENT_LEGEND } from "./RaceEventOverlays";

interface LapStart {
  lap: number;
  t: number;
}

function lapStarts(race: TSPoint[]): LapStart[] {
  const out: LapStart[] = [];
  let prev = -1;
  for (const p of race) {
    const lap = Number(p.lap_number);
    if (lap > 0 && lap !== prev) {
      out.push({ lap, t: Number(p.t) });
      prev = lap;
    }
  }
  return out;
}

/** Whole-race strip: race-control periods, events, pit stops and lap ticks. Click a spot to zoom to that lap. */
export function RaceTimeline({
  race,
  periods,
  markers,
  pitTs,
  selectedLap,
  onSelectLap,
}: {
  race: TSPoint[];
  periods: ChartPeriod[];
  markers: ChartMarker[];
  pitTs: number[];
  selectedLap: number | "all";
  onSelectLap: (lap: number | "all") => void;
}) {
  const ts = race.map((p) => Number(p.t)).filter(Number.isFinite);
  if (ts.length < 2) return null;
  const t0 = ts[0];
  const t1 = Math.max(ts[ts.length - 1], ...periods.map((p) => p.end));
  const span = Math.max(1, t1 - t0);
  const pct = (t: number) => `${Math.min(100, Math.max(0, ((t - t0) / span) * 100))}%`;
  const starts = lapStarts(race);
  const every = Math.max(1, Math.ceil(starts.length / 12));
  const sel = selectedLap === "all" ? null : starts.findIndex((s) => s.lap === selectedLap);

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const t = t0 + ((e.clientX - box.left) / box.width) * span;
    let lap: number | null = null;
    for (const s of starts) {
      if (s.t <= t) lap = s.lap;
      else break;
    }
    if (lap == null) return;
    onSelectLap(selectedLap === lap ? "all" : lap);
  }

  return (
    <div className="timeline">
      <div className="timeline-bar" onClick={onClick} role="presentation" title="Click to zoom the charts to that lap">
        {starts.map((s, i) =>
          i % 2 ? (
            <span
              key={`lap-${s.lap}`}
              className="tl-lap"
              style={{ left: pct(s.t), width: `calc(${pct(starts[i + 1]?.t ?? t1)} - ${pct(s.t)})` }}
            />
          ) : null,
        )}
        {sel != null && sel >= 0 ? (
          <span
            className="tl-sel"
            style={{
              left: pct(starts[sel].t),
              width: `calc(${pct(starts[sel + 1]?.t ?? t1)} - ${pct(starts[sel].t)})`,
            }}
          />
        ) : null}
        {periods.map((p, i) => (
          <span
            key={`p-${p.kind}-${i}`}
            className={`tl-period tl-period--${p.kind}`}
            style={{
              left: pct(p.start),
              width: `max(3px, calc(${pct(p.end)} - ${pct(p.start)}))`,
              background: EVENT_COLORS[p.kind],
            }}
            title={`${p.label}${p.lap != null ? ` · lap ${p.lap}` : ""} · ${formatEventDuration(p.end - p.start)}`}
          />
        ))}
        {pitTs.map((t) => (
          <span key={`pit-${t}`} className="tl-tick tl-tick--pit" style={{ left: pct(t) }} title={`Pit · ${formatRaceClock(t)}`} />
        ))}
        {markers.map((m, i) => (
          <span
            key={`m-${m.kind}-${i}`}
            className="tl-tick"
            style={{ left: pct(m.t), background: EVENT_COLORS[m.kind] }}
            title={`${m.label}${m.lap != null ? ` · lap ${m.lap}` : ""}`}
          />
        ))}
      </div>
      <div className="timeline-axis">
        {starts
          .filter((_, i) => i % every === 0)
          .map((s) => (
            <span key={`ax-${s.lap}`} style={{ left: pct(s.t) }}>
              L{s.lap}
            </span>
          ))}
      </div>
    </div>
  );
}

export function RaceEventLegend({
  periods,
  markers,
  hasPits,
}: {
  periods: ChartPeriod[];
  markers: ChartMarker[];
  hasPits: boolean;
}) {
  const present = new Set<string>([...periods.map((p) => p.kind), ...markers.map((m) => m.kind)]);
  const chips = EVENT_LEGEND.filter((item) => present.has(item.kind));

  const rows = [
    ...periods
      .filter((p) => p.kind !== "yellow" || p.end - p.start >= 8)
      .map((p) => ({
        key: `${p.kind}-${p.start}`,
        kind: p.kind as string,
        t: p.start,
        title: p.label,
        detail: [p.lap != null ? `Lap ${p.lap}` : null, formatEventDuration(p.end - p.start)]
          .filter(Boolean)
          .join(" · "),
      })),
    ...markers.map((m) => ({
      key: `${m.kind}-${m.t}`,
      kind: m.kind as string,
      t: m.t,
      title: m.label,
      detail: m.lap != null ? `Lap ${m.lap}` : "",
    })),
  ].sort((a, b) => a.t - b.t);

  const flags = periods.some((p) => p.kind !== "formation_safety_car");

  return (
    <div className="race-events">
      <div className="race-event-chips">
        {chips.map((c) => (
          <span key={c.kind} className="race-event-chip">
            <i
              className={"line" in c ? "chip-line" : "chip-swatch"}
              style={{ background: EVENT_COLORS[c.kind] }}
            />
            {c.label}
          </span>
        ))}
        {hasPits ? (
          <span className="race-event-chip">
            <i className="chip-line" style={{ background: EVENT_COLORS.pit }} />
            Pit stop
          </span>
        ) : null}
      </div>
      {!flags ? <p className="muted race-clean">No flags, safety cars or red flags recorded.</p> : null}
      <ol className="race-event-list">
        {rows.map((r) => (
          <li key={r.key} style={{ ["--ev" as string]: EVENT_COLORS[r.kind] ?? "#8c95a8" }}>
            <span className="ev-time mono">{formatRaceClock(r.t)}</span>
            <strong>{r.title}</strong>
            {r.detail ? <span className="ev-detail">{r.detail}</span> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
