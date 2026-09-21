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

export function formatSessionDate(iso: string | null | undefined): string {
  if (!iso) return "unknown date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "unknown date";
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function sessionListLabel(s: {
  track_name?: string;
  session_type_name?: string;
  first_seen_at?: string | null;
  sample_count?: number;
}): string {
  const track = s.track_name?.trim() || "Unknown track";
  const type = s.session_type_name && s.session_type_name !== "Unknown" ? s.session_type_name : "";
  const date = formatSessionDate(s.first_seen_at);
  return type ? `${track} · ${type} · ${date}` : `${track} · ${date}`;
}
