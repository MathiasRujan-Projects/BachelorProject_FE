export function formatLapTimeMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return "—";
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mil = total % 1000;
  return `${m}:${String(s).padStart(2, "0")}.${String(mil).padStart(3, "0")}`;
}

export function formatGapMs(ms: number | null | undefined, isLeader = false): string {
  if (isLeader || ms == null) return "—";
  const total = Math.max(0, Math.round(ms));
  if (total >= 60000) {
    const mins = Math.floor(total / 60000);
    const secs = ((total % 60000) / 1000).toFixed(3).padStart(6, "0");
    return `+${mins}:${secs}`;
  }
  return `+${(total / 1000).toFixed(3)}`;
}

export function formatDeltaMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  const sign = ms > 0 ? "+" : ms < 0 ? "−" : "";
  return `${sign}${Math.abs(ms / 1000).toFixed(3)}`;
}

export function formatSessionClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function signedPosition(change: number): string {
  if (change > 0) return `+${change}`;
  if (change < 0) return String(change);
  return "0";
}

export function formatInt(n: number): string {
  return Math.round(n).toLocaleString();
}
