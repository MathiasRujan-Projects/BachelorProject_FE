import { useEffect, useRef } from "react";
import type { RaceControlState, TrackMapState } from "../types";
import { Panel } from "./Panel";

function sectorStroke(flag: RaceControlState["sectorFlags"][number]): string {
  if (flag === "red") return "#ef4444";
  if (flag === "yellow" || flag === "double_yellow" || flag === "safety_car" || flag === "virtual_safety_car") {
    return "#facc15";
  }
  if (flag === "green") return "#22c55e";
  return "#4b6288";
}

export function TrackMapPanel({
  map,
  raceControl,
  demo,
}: {
  map: TrackMapState;
  raceControl: RaceControlState;
  demo?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#07080a";
    ctx.fillRect(0, 0, w, h);
    if (map.path.length < 2) {
      ctx.fillStyle = "#8b93a3";
      ctx.font = "12px IBM Plex Sans, sans-serif";
      ctx.fillText("No track path", 14, 24);
      return;
    }
    const xs = map.path.map((p) => p.x);
    const zs = map.path.map((p) => p.z);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const pad = 18;
    const scale = Math.min((w - pad * 2) / Math.max(1e-3, maxX - minX), (h - pad * 2) / Math.max(1e-3, maxZ - minZ));
    const to = (x: number, z: number) => ({
      x: pad + (x - minX) * scale,
      y: h - pad - (z - minZ) * scale,
    });

    const n = map.path.length;
    const thirds = [Math.floor(n / 3), Math.floor((2 * n) / 3), n];
    let start = 0;
    thirds.forEach((end, i) => {
      ctx.beginPath();
      ctx.strokeStyle = sectorStroke(raceControl.sectorFlags[i] ?? "none");
      ctx.lineWidth = 3;
      const first = to(map.path[start].x, map.path[start].z);
      ctx.moveTo(first.x, first.y);
      for (let k = start + 1; k < end; k += 1) {
        const p = to(map.path[k].x, map.path[k].z);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      start = Math.max(0, end - 1);
    });

    for (const car of map.nearby) {
      const p = to(car.x, car.z);
      ctx.fillStyle = car.isPlayer ? "#ff5b3d" : "#d1d5db";
      ctx.beginPath();
      ctx.arc(p.x, p.y, car.isPlayer ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (map.player) {
      const p = to(map.player.x, map.player.z);
      ctx.strokeStyle = "#ff5b3d";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (map.scActive || map.vscActive) {
      ctx.fillStyle = "#fb923c";
      ctx.font = "700 11px IBM Plex Sans, sans-serif";
      ctx.fillText(map.scActive ? "SC" : "VSC", 12, 18);
    }
  }, [map, raceControl]);

  return (
    <Panel title="Track map" origin={demo ? "demo" : "live"} className="figma-map-panel">
      <p className="figma-map-meta">
        {map.name} · {(map.lengthM / 1000).toFixed(3)} km
      </p>
      <div className="figma-map-canvas">
        <canvas ref={ref} width={640} height={200} />
      </div>
    </Panel>
  );
}
