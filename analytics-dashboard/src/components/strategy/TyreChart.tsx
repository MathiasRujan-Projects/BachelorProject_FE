import { useState, type PointerEvent } from "react";

type LapPoint = {
  lap: number;
  compound: number;
  life_pct: number;
  penalty_ms: number;
  stint: number;
  compound_name?: string;
};

const W = 1000;
const H = 420;
const PAD = { l: 64, r: 76, t: 44, b: 48 };
const NEUTRAL = "#8c95a8";

function xOf(lap: number, total: number) {
  const width = W - PAD.l - PAD.r;
  return PAD.l + ((lap - 0.5) / Math.max(total, 1)) * width;
}

function yLife(life: number) {
  const height = H - PAD.t - PAD.b;
  return PAD.t + (1 - Math.max(0, Math.min(100, life)) / 100) * height;
}

function yPenalty(ms: number, scale: number) {
  const height = H - PAD.t - PAD.b;
  const safe = Math.max(scale, 1);
  return PAD.t + (1 - Math.max(0, ms) / safe) * height;
}

function lapTicks(total: number, pitLaps: number[]) {
  const step = total > 60 ? 10 : total > 24 ? 5 : total > 10 ? 2 : 1;
  const near = Math.max(1, Math.round(total / 30));
  const marks = [1];
  for (let lap = step; lap <= total - near; lap += step) if (lap - 1 > near) marks.push(lap);
  marks.push(total);
  return [...new Set(marks)].filter((lap) => !pitLaps.some((pit) => Math.abs(pit - lap) <= near));
}

function secondsPerLap(ms: number) {
  return `${(ms / 1000).toFixed(ms >= 10000 ? 1 : 2)} s`;
}

export function TyreChart({
  points,
  total,
  penaltyScale,
  pitLaps,
  colorOf,
  nameOf,
}: {
  points: LapPoint[];
  total: number;
  /** Shared by every chart on the page so the dashed lines compare. */
  penaltyScale: number;
  pitLaps: number[];
  colorOf?: (code: number) => string;
  nameOf?: (code: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length || total < 2) {
    return <div className="tyre-chart tyre-chart--empty">Optimize a strategy to draw the tyre trace.</div>;
  }
  const bottom = H - PAD.b;
  const groups: LapPoint[][] = [];
  points.forEach((point) => {
    const last = groups[groups.length - 1];
    if (!last || last[0].stint !== point.stint) groups.push([point]);
    else last.push(point);
  });
  const color = (code: number) => colorOf?.(code) || NEUTRAL;
  const name = (point: LapPoint) => nameOf?.(point.compound) || point.compound_name || `C${point.compound}`;
  const penaltyPath = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${xOf(point.lap, total).toFixed(1)} ${yPenalty(point.penalty_ms, penaltyScale).toFixed(1)}`)
    .join(" ");
  const scale = Math.max(penaltyScale, 1);
  const active = hover == null ? null : points.find((point) => point.lap === hover) || null;

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    setHover(Math.round(lapAtRatio((event.clientX - box.left) / box.width, total)));
  }

  let tip = null;
  if (active) {
    const x = xOf(active.lap, total);
    const width = 236;
    const left = x + 14 + width > W - PAD.r ? x - 14 - width : x + 14;
    tip = (
      <g className="tyre-hover" pointerEvents="none">
        <line x1={x} x2={x} y1={PAD.t} y2={bottom} />
        <circle cx={x} cy={yLife(active.life_pct)} r={6} fill={color(active.compound)} />
        <circle cx={x} cy={yPenalty(active.penalty_ms, scale)} r={5} className="tyre-hover__dot" />
        <rect x={left} y={PAD.t + 4} width={width} height={92} rx={8} />
        <text x={left + 14} y={PAD.t + 30} className="tyre-hover__title">Lap {active.lap} · {name(active)}</text>
        <text x={left + 14} y={PAD.t + 56}>Tyre life {active.life_pct.toFixed(1)}%</text>
        <text x={left + 14} y={PAD.t + 80}>Age loss +{secondsPerLap(active.penalty_ms)}/lap</text>
      </g>
    );
  }

  return (
    <svg
      className="tyre-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Modelled tyre life and tyre-age time loss per lap"
      onPointerMove={onMove}
      onPointerLeave={() => setHover(null)}
    >
      <text x={PAD.l} y={22} className="tyre-axis">Tyre life %</text>
      <text x={W - PAD.r} y={22} className="tyre-axis tyre-axis--right">Age loss · s/lap (relative)</text>
      {[0, 25, 50, 75, 100].map((mark) => (
        <g key={mark}>
          <line x1={PAD.l} x2={W - PAD.r} y1={yLife(mark)} y2={yLife(mark)} className={mark % 50 ? "tyre-grid tyre-grid--minor" : "tyre-grid"} />
          <text x={PAD.l - 10} y={yLife(mark) + 5} className="tyre-tick">{mark}</text>
        </g>
      ))}
      {[0, 0.5, 1].map((share) => (
        <text key={share} x={W - PAD.r + 10} y={yPenalty(scale * share, scale) + 5} className="tyre-tick tyre-tick--right">
          {secondsPerLap(scale * share)}
        </text>
      ))}
      {groups.map((group) => {
        const first = group[0];
        const last = group[group.length - 1];
        const roof = group.map((point) => `${xOf(point.lap, total).toFixed(1)},${yLife(point.life_pct).toFixed(1)}`).join(" ");
        const fill = color(first.compound);
        return (
          <g key={first.stint}>
            <polygon
              points={`${xOf(first.lap, total).toFixed(1)},${bottom} ${roof} ${xOf(last.lap, total).toFixed(1)},${bottom}`}
              fill={fill}
              opacity={0.42}
            />
            <polyline points={roof} fill="none" stroke={fill} strokeWidth={3} />
          </g>
        );
      })}
      <path d={penaltyPath} className="tyre-penalty-halo" />
      <path d={penaltyPath} className="tyre-penalty" />
      {pitLaps.map((lap) => (
        <g key={lap}>
          <line x1={xOf(lap, total)} x2={xOf(lap, total)} y1={PAD.t} y2={bottom} className="tyre-pit" />
          <text x={xOf(lap, total)} y={bottom + 24} className="tyre-pit-label">L{lap}</text>
        </g>
      ))}
      {lapTicks(total, pitLaps).map((lap) => (
        <text key={lap} x={xOf(lap, total)} y={bottom + 24} className="tyre-tick tyre-tick--x">{lap}</text>
      ))}
      {tip}
    </svg>
  );
}

export function chartMarkerLeft(lap: number, total: number) {
  const ratio = (xOf(lap, total) / W) * 100;
  return `${ratio}%`;
}

/** Inverse of the marker position: a 0–1 ratio across the chart to a lap. */
export function lapAtRatio(ratio: number, total: number) {
  const width = W - PAD.l - PAD.r;
  const lap = ((ratio * W - PAD.l) / width) * Math.max(total, 1) + 0.5;
  return Math.min(total, Math.max(1, lap));
}
