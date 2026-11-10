import type {
  CorpusMlReadiness,
  DnaEligibleRace,
  DnaMethodology,
  DriverProfile,
  EngineerPreferences,
  RaceEventsResponse,
  SeriesResponse,
  SessionListItem,
  SessionMlReadiness,
  SummaryResponse,
  PdmModel,
  PdmRegistry,
  PdmSelected,
  PdmTraceRow,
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

export async function fetchDriverProfile(): Promise<DriverProfile> {
  const res = await fetch(apiUrl("/api/profile"));
  return parseJson<DriverProfile>(res);
}

export async function fetchDnaRaces(): Promise<{ races: DnaEligibleRace[]; min_races: number; max_races: number }> {
  const res = await fetch(apiUrl("/api/profile/races"));
  return parseJson(res);
}

export async function generateDriverProfile(
  sessionUids: string[],
  driverDisplayName?: string,
): Promise<DriverProfile> {
  const res = await fetch(apiUrl("/api/profile/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_uids: sessionUids, driver_display_name: driverDisplayName }),
  });
  return parseJson<DriverProfile>(res);
}

export async function fetchDnaMethodology(): Promise<DnaMethodology> {
  const res = await fetch(apiUrl("/api/profile/methodology"));
  return parseJson<DnaMethodology>(res);
}

export async function fetchEngineerPreferences(): Promise<EngineerPreferences> {
  const res = await fetch(apiUrl("/api/profile/preferences"));
  return parseJson<EngineerPreferences>(res);
}

export async function saveEngineerPreferences(payload: {
  driver_display_name?: string;
  voice?: string;
  radio_style?: string;
  push_to_talk?: boolean;
}): Promise<EngineerPreferences> {
  const res = await fetch(apiUrl("/api/profile/preferences"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<EngineerPreferences>(res);
}

export async function fetchDriverModels(): Promise<PdmRegistry> {
  const res = await fetch(apiUrl("/api/profile/models"));
  return parseJson<PdmRegistry>(res);
}

export async function fetchSelectedDriverModel(): Promise<PdmSelected> {
  const res = await fetch(apiUrl("/api/profile/models/selected"));
  return parseJson<PdmSelected>(res);
}

export async function fetchDriverModel(modelId: string): Promise<PdmModel> {
  const res = await fetch(apiUrl(`/api/profile/models/${encodeURIComponent(modelId)}`));
  return parseJson<PdmModel>(res);
}

export async function calibrateDriverModel(sessionUids: string[], label?: string): Promise<PdmModel> {
  const res = await fetch(apiUrl("/api/profile/models/calibrate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_uids: sessionUids, label }),
  });
  return parseJson<PdmModel>(res);
}

export async function selectDriverModel(modelId: string): Promise<PdmSelected> {
  const res = await fetch(apiUrl(`/api/profile/models/${encodeURIComponent(modelId)}/select`), {
    method: "POST",
  });
  return parseJson<PdmSelected>(res);
}

export async function deselectDriverModel(): Promise<PdmSelected> {
  const res = await fetch(apiUrl("/api/profile/models/deactivate"), { method: "POST" });
  return parseJson<PdmSelected>(res);
}

export async function activateDriverModel(
  modelId: string,
): Promise<{ ok: boolean; activated: boolean; reason: string }> {
  const res = await fetch(apiUrl(`/api/profile/models/${encodeURIComponent(modelId)}/activate`), {
    method: "POST",
  });
  return parseJson(res);
}

export async function fetchDriverModelTraces(
  modelId: string,
  sessionUid: string,
  every = 5,
): Promise<{ traces: PdmTraceRow[]; n: number }> {
  const q = new URLSearchParams({ session_uid: sessionUid, every: String(every) });
  const res = await fetch(apiUrl(`/api/profile/models/${encodeURIComponent(modelId)}/trace?${q}`));
  return parseJson(res);
}
