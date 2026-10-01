import type { XAxisProps } from "recharts";

export function timeXAxisProps(domain: [number, number]): XAxisProps {
  return {
    dataKey: "t",
    type: "number",
    domain,
    allowDataOverflow: false,
    stroke: "#8b95a8",
    fontSize: 11,
    tickFormatter: (v: number) => `${Number(v).toFixed(0)}s`,
  };
}
