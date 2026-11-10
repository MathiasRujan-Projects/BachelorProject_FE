import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLapTraces } from "../hooks/useLapTraces";
import type { TSPoint } from "../types";
import { C, MONO, chartMargin, gridProps, tooltipProps, yAxisProps } from "../util/chartTheme";
import { formatLapTimeMs } from "../util/format";
import { deltaSeries, lapInfoFromRace, type LapInfo } from "../util/lapCompare";
import { ChaseMap, signed } from "./ChaseMap";
import { Panel } from "./Panel";

const MAX_LAPS = 5;
/** Fastest lap gets purple, the usual timing-screen colour. */
const PALETTE = [C.purple, C.cyan, C.yellow, C.orange, C.pink];

interface Props {
  sessionUid: string | null;
  vehicleIdx: number;
  /** Thinned whole-race series. */
  race: TSPoint[];
  raceOrigin: number;
}

export function LapCompare({ sessionUid, vehicleIdx, race, raceOrigin }: Props) {
  const infos = useMemo(() => lapInfoFromRace(race), [race]);
  const [selected, setSelected] = useState<number[]>([]);

  const fastest = useMemo(
    () => infos.reduce<LapInfo | null>((best, i) => (!best || i.timeMs < best.timeMs ? i : best), null),
    [infos],
  );
  const selectedInfos = useMemo(
    () => selected.map((l) => infos.find((i) => i.lap === l)).filter((i): i is LapInfo => i != null),
    [selected, infos],
  );

  const { traces, loading, error } = useLapTraces({
    sessionUid,
    vehicleIdx,
    laps: selectedInfos,
    race,
    raceOrigin,
  });

  const ranked = useMemo(() => [...traces].sort((a, b) => a.timeS - b.timeS), [traces]);
  const colors = useMemo(() => ranked.map((_, i) => PALETTE[i % PALETTE.length]), [ranked]);
  const colorOf = (lap: number) => {
    const i = ranked.findIndex((t) => t.lap === lap);
    return i >= 0 ? colors[i] : C.tick;
  };
  const delta = useMemo(
    () => (ranked.length > 1 ? deltaSeries(ranked[0], ranked.slice(1)) : []),
    [ranked],
  );

  const add = (lap: number) =>
    setSelected((s) => (s.includes(lap) || s.length >= MAX_LAPS ? s : [...s, lap]));
  const remove = (lap: number) => setSelected((s) => s.filter((l) => l !== lap));
  const full = selected.length >= MAX_LAPS;
  const available = infos.filter((i) => !selected.includes(i.lap));
  const unread = selectedInfos.length - traces.length;

  return (
    <>
      <Panel
        title="Lap comparison"
        className="panel--wide"
        tag={<span className="panel-tag">{selected.length} / {MAX_LAPS} laps</span>}
        hint="Pick up to five laps. The fastest one is the reference; the others are measured against it."
      >
        <div className="cmp-picker">
          <label className="field">
            <span>Add lap</span>
            <select
              className="input"
              value=""
              disabled={full || !available.length}
              onChange={(e) => {
                if (e.target.value) add(Number(e.target.value));
              }}
            >
              <option value="">{full ? "Maximum reached" : "Choose a lap…"}</option>
              {available.map((i) => (
                <option key={i.lap} value={i.lap}>
                  Lap {i.lap} · {formatLapTimeMs(i.timeMs)}
                  {i.lap === fastest?.lap ? " · fastest" : ""}
                  {i.pit ? " · pit" : ""}
                </option>
              ))}
            </select>
          </label>
          {fastest && !selected.includes(fastest.lap) && !full ? (
            <button type="button" className="pill-btn" onClick={() => add(fastest.lap)}>
              + Fastest (L{fastest.lap})
            </button>
          ) : null}
          {selected.length ? (
            <button type="button" className="pill-btn" onClick={() => setSelected([])}>
              Clear
            </button>
          ) : null}
          {loading ? <span className="status-pill status-pill--busy">Loading laps…</span> : null}
        </div>

        {selected.length ? (
          <div className="cmp-chips">
            {[...selected].sort((a, b) => a - b).map((lap) => (
              <button
                key={lap}
                type="button"
                className="cmp-chip"
                style={{ borderColor: colorOf(lap) }}
                onClick={() => remove(lap)}
                title="Remove lap"
              >
                <i style={{ background: colorOf(lap) }} />
                Lap {lap} <span aria-hidden>×</span>
              </button>
            ))}
          </div>
        ) : null}

        {error ? <p className="panel-note">{error}</p> : null}
        {!loading && unread > 0 ? (
          <p className="panel-note">
            {unread === 1 ? "One lap has" : `${unread} laps have`} no motion or timing samples stored, so
            {unread === 1 ? " it is" : " they are"} left out.
          </p>
        ) : null}
        {selected.length === 0 ? (
          <p className="panel-note">No laps picked yet. Add at least two to compare them.</p>
        ) : null}

        {ranked.length ? (
          <table className="cmp-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Lap</th>
                <th>Time</th>
                <th>To fastest</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((t, i) => (
                <tr key={t.lap}>
                  <td>{i + 1}</td>
                  <td>
                    <i className="cmp-dot" style={{ background: colors[i] }} />
                    Lap {t.lap}
                    {t.pit ? <em className="cmp-tag">pit</em> : null}
                  </td>
                  <td className="mono">{formatLapTimeMs(t.timeS * 1000)}</td>
                  <td className="mono">{i === 0 ? "—" : `${signed(t.timeS - ranked[0].timeS)} s`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Panel>

      {ranked.length > 1 ? (
        <div className="grid grid--track">
          <Panel
            title="Chase view"
            tag={<span className="panel-tag">Following lap {ranked[0].lap}</span>}
            hint="All laps start together at the line. The camera stays on the fastest car, so a slower lap falls behind it."
          >
            <ChaseMap traces={ranked} colors={colors} />
          </Panel>
          <Panel
            title="Time delta"
            tag={<span className="panel-tag mono">s vs lap {ranked[0].lap}</span>}
            hint="Above zero means slower than the reference at that point of the lap."
          >
            <ResponsiveContainer width="100%" height={330}>
              <LineChart data={delta} margin={chartMargin}>
                <CartesianGrid {...gridProps} />
                <XAxis
                  dataKey="d"
                  type="number"
                  domain={[0, "dataMax"]}
                  stroke={C.axis}
                  tickLine={false}
                  tick={{ fill: C.tick, fontSize: 11, fontFamily: MONO }}
                  tickFormatter={(v) => `${Math.round(Number(v))}m`}
                />
                <YAxis {...yAxisProps} tickFormatter={(v) => Number(v).toFixed(1)} />
                <Tooltip
                  {...tooltipProps}
                  labelFormatter={(d) => `${Math.round(Number(d))} m into the lap`}
                  formatter={(v: number, name: string) => [`${signed(Number(v))} s`, name]}
                />
                <ReferenceLine y={0} stroke={colors[0]} strokeDasharray="4 4" />
                {ranked.slice(1).map((t, i) => (
                  <Line
                    key={t.lap}
                    type="monotone"
                    dataKey={`l${t.lap}`}
                    name={`Lap ${t.lap}`}
                    stroke={colors[i + 1]}
                    dot={false}
                    strokeWidth={1.8}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </Panel>
        </div>
      ) : null}
    </>
  );
}
