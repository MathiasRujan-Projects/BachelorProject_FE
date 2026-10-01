import { useEffect, useMemo, useState } from "react";
import {
  Brush,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TSPoint } from "../types";
import { decimatePedalSeries } from "../util/chartDecimate";

const OVERVIEW_MAX = 2600;

interface Props {
  driver: TSPoint[];
  pitTs: number[];
  xDomain: [number, number];
}

export function ThrottleBrakeChart({ driver, pitTs, xDomain }: Props) {
  const overview = useMemo(() => decimatePedalSeries(driver, OVERVIEW_MAX), [driver]);
  const fullLast = Math.max(0, overview.length - 1);

  /** null = show full overview; after brush interaction, store index range */
  const [range, setRange] = useState<{ start: number; end: number } | null>(null);

  useEffect(() => {
    setRange(null);
  }, [overview]);

  const start = range?.start ?? 0;
  const end = Math.min(range?.end ?? fullLast, fullLast);
  const safeStart = Math.min(start, end);

  const visible = useMemo(
    () => (overview.length ? overview.slice(safeStart, end + 1) : []),
    [overview, safeStart, end],
  );

  const chartDomain = useMemo((): [number, number] => {
    if (!visible.length) return xDomain;
    const ts = visible.map((p) => Number(p.t)).filter((t) => Number.isFinite(t));
    if (!ts.length) return xDomain;
    const t0 = Math.min(...ts);
    const t1 = Math.max(...ts);
    if (t1 <= t0) return xDomain;
    return [t0, t1];
  }, [visible, xDomain]);

  return (
    <div className="chart-card">
      <h3>Throttle vs brake</h3>
      <p className="chart-hint muted">
        Step lines show pedal position. Selecting a lap zooms these charts to that lap. The strip
        below is this window (downsampled); drag its handles to zoom further.
      </p>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={visible} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a3346" />
          <XAxis
            dataKey="t"
            type="number"
            domain={chartDomain}
            allowDataOverflow={false}
            stroke="#8b95a8"
            fontSize={11}
            tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
          />
          <YAxis domain={[0, 1]} stroke="#8b95a8" fontSize={11} tickFormatter={(v) => `${v}`} />
          <Tooltip
            contentStyle={{ background: "#151a24", border: "1px solid #2a3346" }}
            labelFormatter={(v) => `t ${Number(v).toFixed(2)}s`}
          />
          <Legend />
          {pitTs.map((x) => (
            <ReferenceLine key={`p-${x}`} x={x} stroke="#6c9eff" strokeDasharray="4 4" />
          ))}
          <Line
            type="stepAfter"
            dataKey="throttle"
            stroke="#4ade80"
            dot={false}
            strokeWidth={1.75}
            isAnimationActive={false}
          />
          <Line
            type="stepAfter"
            dataKey="brake"
            stroke="#f87171"
            dot={false}
            strokeWidth={1.75}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      {overview.length > 1 && (
        <ResponsiveContainer width="100%" height={56}>
          <LineChart data={overview} margin={{ top: 2, right: 16, left: 0, bottom: 2 }}>
            <XAxis dataKey="t" type="number" domain={xDomain} allowDataOverflow={false} hide tick={false} />
            <YAxis hide domain={[0, 1]} />
            <Line
              type="stepAfter"
              dataKey="throttle"
              stroke="#4ade80"
              dot={false}
              strokeWidth={1}
              isAnimationActive={false}
            />
            <Line
              type="stepAfter"
              dataKey="brake"
              stroke="#f87171"
              dot={false}
              strokeWidth={1}
              isAnimationActive={false}
            />
            <Brush
              dataKey="t"
              height={18}
              stroke="#6c9eff"
              fill="rgba(108, 158, 255, 0.12)"
              travellerWidth={7}
              startIndex={safeStart}
              endIndex={end}
              onChange={(r) => {
                if (r?.startIndex != null && r?.endIndex != null) {
                  setRange({ start: r.startIndex, end: r.endIndex });
                }
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
