export function formatLapTimeMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return "—";
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mil = total % 1000;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(mil).padStart(3, "0")}`;
}

export function weatherLabel(code: number): string {
  const w = ["Clear", "Light cloud", "Overcast", "Light rain", "Heavy rain", "Storm"];
  return w[code] ?? `Code ${code}`;
}
