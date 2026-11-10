import { useEffect, useRef } from "react";
import type { TSPoint } from "../types";

interface TrackMapProps {
  points: TSPoint[];
}

export function TrackMap({ points }: TrackMapProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const valid = points.filter(
      (p) => Number.isFinite(Number(p.pos_x)) && Number.isFinite(Number(p.pos_z)),
    );
    if (valid.length < 2) {
      ctx.fillStyle = "#5a6275";
      ctx.font = '600 15px "Titillium Web", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("Not enough motion samples", w / 2, h / 2);
      return;
    }

    const xs = valid.map((p) => Number(p.pos_x));
    const zs = valid.map((p) => Number(p.pos_z));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const spanX = Math.max(1e-3, maxX - minX);
    const spanZ = Math.max(1e-3, maxZ - minZ);
    const pad = 28;
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) / 2;
    const offY = (h - spanZ * scale) / 2;

    const toScreen = (x: number, z: number) => ({
      x: offX + (x - minX) * scale,
      y: h - offY - (z - minZ) * scale,
    });

    const trace = () => {
      ctx.beginPath();
      const first = toScreen(xs[0], zs[0]);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < valid.length; i += 1) {
        const p = toScreen(xs[i], zs[i]);
        ctx.lineTo(p.x, p.y);
      }
    };

    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "#232a38";
    ctx.lineWidth = 9;
    trace();
    ctx.stroke();
    ctx.strokeStyle = "rgba(238, 241, 246, 0.85)";
    ctx.lineWidth = 2;
    trace();
    ctx.stroke();

    const start = toScreen(xs[0], zs[0]);
    ctx.fillStyle = "#22d36b";
    ctx.beginPath();
    ctx.arc(start.x, start.y, 5, 0, Math.PI * 2);
    ctx.fill();

    const last = toScreen(xs[xs.length - 1], zs[zs.length - 1]);
    ctx.shadowColor = "#e10600";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#e10600";
    ctx.beginPath();
    ctx.arc(last.x, last.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [points]);

  return (
    <div className="track-canvas-wrap">
      <canvas ref={ref} width={900} height={420} />
      <div className="track-legend">
        <span><i style={{ background: "#22d36b" }} />Start</span>
        <span><i style={{ background: "#e10600" }} />End</span>
      </div>
    </div>
  );
}
