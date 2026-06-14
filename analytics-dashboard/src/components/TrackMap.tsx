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
    ctx.fillStyle = "#080b10";
    ctx.fillRect(0, 0, w, h);

    const valid = points.filter(
      (p) => Number.isFinite(Number(p.pos_x)) && Number.isFinite(Number(p.pos_z)),
    );
    if (valid.length < 2) {
      ctx.fillStyle = "#8b95a8";
      ctx.font = "14px Segoe UI";
      ctx.fillText("Not enough motion samples", 16, 28);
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
    const pad = 24;
    const sx = (w - pad * 2) / spanX;
    const sz = (h - pad * 2) / spanZ;
    const scale = Math.min(sx, sz);

    const toScreen = (x: number, z: number) => ({
      x: pad + (x - minX) * scale,
      y: h - pad - (z - minZ) * scale,
    });

    ctx.strokeStyle = "#3d4f6f";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const first = toScreen(Number(valid[0].pos_x), Number(valid[0].pos_z));
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < valid.length; i += 1) {
      const p = toScreen(Number(valid[i].pos_x), Number(valid[i].pos_z));
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    const last = toScreen(Number(valid[valid.length - 1].pos_x), Number(valid[valid.length - 1].pos_z));
    ctx.fillStyle = "#ff5b3d";
    ctx.beginPath();
    ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }, [points]);

  return (
    <div className="track-canvas-wrap">
      <canvas ref={ref} width={900} height={360} />
    </div>
  );
}
