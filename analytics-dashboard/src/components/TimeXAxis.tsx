import type { XAxisProps } from "recharts";
import { C, MONO, formatRaceClock } from "../util/chartTheme";

export function timeXAxisProps(domain: [number, number]): XAxisProps {
  return {
    dataKey: "t",
    type: "number",
    domain,
    allowDataOverflow: false,
    stroke: C.axis,
    tick: { fill: C.tick, fontSize: 11, fontFamily: MONO },
    tickLine: false,
    tickFormatter: (v: number) => formatRaceClock(v),
    minTickGap: 28,
  };
}
