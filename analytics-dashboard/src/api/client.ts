import type {
  CorpusMlReadiness,
  RaceEventsResponse,
  SeriesResponse,
  SessionListItem,
  SessionMlReadiness,
  SummaryResponse,
} from "../types";

/**
 * FastAPI runs on :8000. Vite dev uses proxy (relative URLs).
 * Production build is served from :5173 without a proxy → use absolute API URL.
 */
function apiBase(): string {
  const v = import.meta.env.VITE_API_URL;
  if (typeof v === "string" && v.trim()) return v.trim().replace(/\/$/, "");
  if (import.meta.env.DEV) return "";
  return "http://127.0.0.1:8000";
}

function apiUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  const b = apiBase();
  return b ? `${b}${p}` : p;
}

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const detail = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail ?? res.statusText);
    throw new Error(detail || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchSessionList(limit = 80): Promise<SessionListItem[]> {
  const res = await fetch(apiUrl(`/sessions?limit=${limit}`));
  const data = await parseJson<{ sessions: SessionListItem[] }>(res);
  return data.sessions ?? [];
}

export async function fetchSeries(
  sessionUid: string,
  path: string,
  maxPoints: number,
  vehicleIdx = -1,
  opts?: { tMin?: number; tMax?: number; signal?: AbortSignal },
): Promise<SeriesResponse> {
  const q = new URLSearchParams({
    max_points: String(maxPoints),
    vehicle_idx: String(vehicleIdx),
  });
  if (opts?.tMin != null) q.set("t_min", String(opts.tMin));
  if (opts?.tMax != null) q.set("t_max", String(opts.tMax));
  const res = await fetch(apiUrl(`/session/${encodeURIComponent(sessionUid)}/${path}?${q}`), {
    signal: opts?.signal,
  });
  return parseJson<SeriesResponse>(res);
}

export async function fetchRaceEvents(sessionUid: string, vehicleIdx = -1): Promise<RaceEventsResponse> {
  const res = await fetch(
    apiUrl(`/session/${encodeURIComponent(sessionUid)}/race-events?vehicle_idx=${vehicleIdx}`),
  );
  return parseJson<RaceEventsResponse>(res);
}

export async function fetchSummary(sessionUid: string, vehicleIdx = -1): Promise<SummaryResponse> {
  const res = await fetch(
    apiUrl(`/session/${encodeURIComponent(sessionUid)}/summary?vehicle_idx=${vehicleIdx}`),
  );
  return parseJson<SummaryResponse>(res);
}

export async function fetchSessionMlReadiness(
  sessionUid: string,
  vehicleIdx = -1,
): Promise<SessionMlReadiness> {
  const res = await fetch(
    apiUrl(`/session/${encodeURIComponent(sessionUid)}/ml-readiness?vehicle_idx=${vehicleIdx}`),
  );
  return parseJson<SessionMlReadiness>(res);
}

export async function fetchCorpusMlReadiness(limit = 100): Promise<CorpusMlReadiness> {
  const res = await fetch(apiUrl(`/ml-readiness?limit=${limit}`));
  return parseJson<CorpusMlReadiness>(res);
}

export async function deleteSession(sessionUid: string): Promise<{ ok: boolean; deleted: number; session_uid: string }> {
  const res = await fetch(apiUrl(`/sessions/${encodeURIComponent(sessionUid)}`), {
    method: "DELETE",
  });
  return parseJson(res);
}
