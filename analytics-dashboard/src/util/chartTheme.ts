export const MONO = '"JetBrains Mono", ui-monospace, monospace';

export const C = {
  grid: "#1e2430",
  axis: "#2a3142",
  tick: "#8c95a8",
  text: "#eef1f6",
  red: "#e10600",
  speed: "#eef1f6",
  throttle: "#22d36b",
  brake: "#ff2e3a",
  steer: "#b05cff",
  purple: "#b05cff",
  green: "#22d36b",
  yellow: "#ffd23f",
  orange: "#ff8a00",
  blue: "#3d8bff",
  cyan: "#22d3ee",
  pink: "#ff5fa2",
  pit: "#3d8bff",
  tyre: { FL: "#ffd23f", FR: "#ff8a00", RL: "#3d8bff", RR: "#22d3ee" },
};

export const gridProps = { strokeDasharray: "2 4", stroke: C.grid, vertical: false } as const;

export const yAxisProps = {
  stroke: C.axis,
  tick: { fill: C.tick, fontSize: 11, fontFamily: MONO },
  tickLine: false,
  axisLine: false,
  width: 52,
} as const;

export const tooltipProps = {
  contentStyle: {
    background: "rgba(11, 13, 18, 0.94)",
    border: "1px solid #2a3142",
    borderRadius: 10,
    boxShadow: "0 10px 28px rgba(0, 0, 0, 0.5)",
    fontFamily: MONO,
    fontSize: 12,
  },
  labelStyle: { color: C.tick, fontWeight: 700, marginBottom: 4 },
  itemStyle: { padding: 0 },
  cursor: { stroke: "#5a6275", strokeDasharray: "3 3" },
} as const;

export const legendProps = {
  iconType: "plainline" as const,
  iconSize: 14,
  wrapperStyle: { fontSize: 12, fontWeight: 700, letterSpacing: 0.6, paddingTop: 6 },
};

export const chartMargin = { top: 22, right: 18, left: 0, bottom: 0 };

export function formatRaceClock(seconds: number): string {
  if (!Number.isFinite(seconds)) return "";
  const sign = seconds < 0 ? "-" : "";
  const s = Math.abs(Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${sign}${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

export const timeLabel = (v: unknown) => `t ${formatRaceClock(Number(v))}`;
