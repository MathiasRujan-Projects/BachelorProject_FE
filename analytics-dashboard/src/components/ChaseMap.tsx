import { useEffect, useMemo, useRef, useState } from "react";
import { headingAt, liveDistanceBehind, liveGap, posAt, type LapTrace } from "../util/lapCompare";

const W = 900;
const H = 420;
const TRAIL_S = 1.2;
const SPEEDS = [0.25, 0.5, 1, 2];

interface Props {
  /** Fastest lap first. The camera follows traces[0]. */
  traces: LapTrace[];
  colors: string[];
}

function clock(s: number): string {
  const t = Math.max(0, s);
  const m = Math.floor(t / 60);
  const sec = t - m * 60;
  return `${m}:${sec.toFixed(3).padStart(6, "0")}`;
}

export function signed(s: number): string {
  return `${s >= 0 ? "+" : "−"}${Math.abs(s).toFixed(3)}`;
}

export function ChaseMap({ traces, colors }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const headingRef = useRef(0);
  const [tau, setTau] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [zoom, setZoom] = useState(300);
  const [headingUp, setHeadingUp] = useState(true);

  const ref = traces[0];
  const endTau = useMemo(() => Math.max(...traces.map((t) => t.timeS)) + 0.5, [traces]);
  const traceKey = traces.map((t) => t.lap).join(",");

  useEffect(() => {
    setTau(0);
  }, [traceKey]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTau((prev) => {
        const next = prev + dt * speed;
        return next >= endTau ? 0 : next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, endTau]);

  const live = useMemo(() => {
    const refTau = Math.min(tau, ref.timeS);
    return traces.map((t, i) =>
      i === 0
        ? null
        : { gap: liveGap(ref, t, refTau), behind: liveDistanceBehind(ref, t, tau) },
    );
  }, [tau, traces, ref]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);

    const refTau = Math.min(tau, ref.timeS);
    const centre = posAt(ref, refTau);

    let phi = 0;
    let cy = H * 0.5;
    if (headingUp) {
      const hd = headingAt(ref, refTau);
      if (hd != null) headingRef.current = hd;
      phi = Math.PI / 2 - headingRef.current;
      cy = H * 0.68;
    }
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    const scale = W / zoom;

    const project = (x: number, z: number) => {
      const u = x - centre.x;
      const v = z - centre.z;
      return {
        x: W / 2 + (u * cos - v * sin) * scale,
        y: cy - (u * sin + v * cos) * scale,
      };
    };

    // The road: the fastest lap's line, drawn once per frame and clipped by the canvas.
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < ref.x.length; i += 1) {
      const p = project(ref.x[i], ref.z[i]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = "#232a38";
    ctx.lineWidth = Math.max(8, 12 * scale);
    ctx.stroke();
    ctx.strokeStyle = "rgba(238, 241, 246, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Slowest first, so the fastest car ends up on top.
    for (let i = traces.length - 1; i >= 0; i -= 1) {
      const tr = traces[i];
      const col = colors[i] ?? "#fff";
      const e = Math.min(tau, tr.timeS);

      ctx.beginPath();
      for (let k = Math.round(TRAIL_S / 0.1); k >= 0; k -= 1) {
        const p = posAt(tr, Math.max(0, e - k * 0.1));
        const s = project(p.x, p.z);
        if (k === Math.round(TRAIL_S / 0.1)) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      }
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;

      const pos = posAt(tr, e);
      const raw = project(pos.x, pos.z);
      const pad = 22;
      const x = Math.min(W - pad, Math.max(pad, raw.x));
      const y = Math.min(H - pad, Math.max(pad, raw.y));
      const offscreen = x !== raw.x || y !== raw.y;

      ctx.shadowColor = col;
      ctx.shadowBlur = i === 0 ? 16 : 10;
      ctx.fillStyle = offscreen ? "#10141c" : col;
      ctx.beginPath();
      ctx.arc(x, y, i === 0 ? 8 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = offscreen ? col : "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();

      const gap = i === 0 ? null : live[i]?.gap;
      const label = gap == null ? `L${tr.lap}` : `L${tr.lap}  ${signed(gap)}s`;
      ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = x > W - 150 ? "right" : "left";
      ctx.textBaseline = "middle";
      const lx = x > W - 150 ? x - 14 : x + 14;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(10, 12, 17, 0.9)";
      ctx.strokeText(label, lx, y - 14);
      ctx.fillStyle = col;
      ctx.fillText(label, lx, y - 14);
    }
  }, [tau, traces, colors, zoom, headingUp, ref, live]);

  return (
    <div className="chase">
      <div className="track-canvas-wrap">
        <canvas ref={canvasRef} width={W} height={H} />
        <div className="chase-clock mono">{clock(tau)}</div>
      </div>

      <div className="chase-controls">
        <button type="button" className="pill-btn" onClick={() => setPlaying((p) => !p)}>
          {playing ? "Pause" : "Play"}
        </button>
        <input
          className="chase-scrub"
          type="range"
          min={0}
          max={endTau}
          step={0.01}
          value={Math.min(tau, endTau)}
          onChange={(e) => setTau(Number(e.target.value))}
          aria-label="Position in lap"
        />
        <label className="field">
          <span>Speed</span>
          <select className="input" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Zoom</span>
          <input
            type="range"
            min={100}
            max={800}
            step={10}
            value={900 - zoom}
            onChange={(e) => setZoom(900 - Number(e.target.value))}
            aria-label="Zoom"
          />
        </label>
        <button
          type="button"
          className={`pill-btn${headingUp ? " pill-btn--on" : ""}`}
          onClick={() => setHeadingUp((v) => !v)}
        >
          Heading up
        </button>
      </div>

      <div className="chase-live">
        {traces.map((t, i) => (
          <div key={t.lap} className="chase-live__row">
            <i style={{ background: colors[i] }} />
            <b>Lap {t.lap}</b>
            {i === 0 ? (
              <span className="muted">reference</span>
            ) : (
              <span className="mono">
                {signed(live[i]?.gap ?? 0)} s · {Math.max(0, live[i]?.behind ?? 0).toFixed(0)} m behind
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
