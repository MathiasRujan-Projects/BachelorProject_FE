import { ReferenceArea, ReferenceLine } from "recharts";
import { C, MONO } from "../util/chartTheme";
import type { ChartMarker, ChartPeriod } from "../util/raceEvents";

export const EVENT_COLORS: Record<string, string> = {
  yellow: "#ffd23f",
  formation_safety_car: "#c4b5fd",
  virtual_safety_car: "#ff9f1a",
  safety_car: "#ffc400",
  red_flag: "#ff1e2d",
  lights_out: "#22d36b",
  restart: "#22d36b",
  chequered: "#eef1f6",
  penalty: "#ff5fa2",
  pit: C.pit,
};

const PERIOD_DRAW = [
  "yellow",
  "formation_safety_car",
  "virtual_safety_car",
  "safety_car",
  "red_flag",
] as const;

const PERIOD_STYLE: Record<string, { opacity: number; label: string }> = {
  yellow: { opacity: 0.1, label: "YELLOW" },
  formation_safety_car: { opacity: 0.12, label: "FORMATION" },
  virtual_safety_car: { opacity: 0.16, label: "VSC" },
  safety_car: { opacity: 0.18, label: "SC" },
  red_flag: { opacity: 0.16, label: "RED FLAG" },
};

const MARKER_DASH: Record<string, string> = {
  lights_out: "6 4",
  restart: "6 4",
  chequered: "2 4",
  penalty: "4 3",
};

const LABEL_FONT = { fontSize: 10, fontWeight: 700, fontFamily: MONO, letterSpacing: 1 };

/** Direct LineChart children. Recharts ignores ReferenceArea/Line nested in a custom component. */
export function raceEventOverlays(periods: ChartPeriod[], markers: ChartMarker[]) {
  const areas = PERIOD_DRAW.flatMap((kind) =>
    periods
      .filter((p) => p.kind === kind)
      .map((p, i) => {
        const style = PERIOD_STYLE[kind];
        const color = EVENT_COLORS[kind];
        return (
          <ReferenceArea
            key={`${kind}-${p.start}-${i}`}
            x1={p.start}
            x2={p.end}
            fill={color}
            fillOpacity={style.opacity}
            ifOverflow="hidden"
            label={
              p.end - p.start >= 20
                ? { value: style.label, fill: color, position: "insideTop", ...LABEL_FONT }
                : undefined
            }
          />
        );
      }),
  );
  const lines = markers.map((m, i) => {
    const color = EVENT_COLORS[m.kind] ?? C.tick;
    return (
      <ReferenceLine
        key={`${m.kind}-${m.t}-${i}`}
        x={m.t}
        stroke={color}
        strokeDasharray={MARKER_DASH[m.kind] ?? "4 4"}
        strokeOpacity={0.8}
        ifOverflow="hidden"
      />
    );
  });
  return [...areas, ...lines];
}

export function pitLines(pitTs: number[], prefix: string) {
  return pitTs.map((x) => (
    <ReferenceLine
      key={`${prefix}-pit-${x}`}
      x={x}
      stroke={C.pit}
      strokeDasharray="4 4"
      ifOverflow="hidden"
      label={{ value: "PIT", fill: C.pit, position: "top", ...LABEL_FONT }}
    />
  ));
}

export const EVENT_LEGEND = [
  { kind: "yellow", label: "Yellow flag" },
  { kind: "virtual_safety_car", label: "VSC" },
  { kind: "safety_car", label: "Safety car" },
  { kind: "formation_safety_car", label: "Formation lap" },
  { kind: "red_flag", label: "Red flag" },
  { kind: "lights_out", label: "Lights out", line: true },
  { kind: "restart", label: "Restart", line: true },
  { kind: "chequered", label: "Chequered flag", line: true },
  { kind: "penalty", label: "Penalty / warning", line: true },
] as const;
