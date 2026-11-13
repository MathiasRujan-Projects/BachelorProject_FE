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
  RadioPttSettings,
  TalkbackStatus,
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
  radio_ptt?: Partial<RadioPttSettings>;
}): Promise<EngineerPreferences> {
  const res = await fetch(apiUrl("/api/profile/preferences"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<EngineerPreferences>(res);
}

export async function fetchTalkbackStatus(): Promise<TalkbackStatus> {
  const res = await fetch(apiUrl("/api/talkback/status"));
  return parseJson<TalkbackStatus>(res);
}

export async function fetchRaceEngineerLive(): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/live-status"));
  return parseJson<Record<string, unknown>>(res);
}

export async function startTalkbackRegistration(timeoutS = 15): Promise<TalkbackStatus["registration"] & { ok?: boolean; error?: string }> {
  const res = await fetch(apiUrl("/api/talkback/register/start"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timeout_s: timeoutS }),
  });
  return parseJson(res);
}

export async function cancelTalkbackRegistration(): Promise<void> {
  const res = await fetch(apiUrl("/api/talkback/register/cancel"), { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  await parseJson(res);
}

export async function finishTalkbackRegistration(): Promise<void> {
  const res = await fetch(apiUrl("/api/talkback/register/finish"), { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  await parseJson(res);
}

export async function previewTalkbackCue(which: "open" | "close"): Promise<{ ok: boolean; playback: string; error?: string | null }> {
  const res = await fetch(apiUrl("/api/talkback/preview"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ which }),
  });
  return parseJson(res);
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

export interface PreraceStint {
  index: number;
  compound_name: string | null;
  start_lap: number;
  end_lap: number;
  laps: number;
  pit_after: boolean;
  pit_lap: number | null;
}

export interface PreracePlan {
  stops: number;
  pit_laps: number[];
  sequence: Array<string | null>;
  stints: PreraceStint[];
  total_ms: number | null;
  relative_ms: number;
  pit_ms: number;
  cliff_ms: number;
  flags: string[];
  time_basis: string;
  feasible: boolean;
}

export interface PreraceDocument {
  status?: string;
  reason?: string;
  generated_utc?: string;
  version?: string;
  time_basis?: string;
  operational_promoted?: boolean;
  operational_note?: string;
  session?: Record<string, unknown>;
  recommended?: PreracePlan;
  alternatives?: PreracePlan[];
  stop_counts?: Record<string, string>;
  warnings?: string[];
  assumptions?: Record<string, unknown>;
  historical?: Record<string, unknown>;
  game_telemetry?: Record<string, unknown>;
  margin_to_next_ms?: number | null;
  tied?: boolean;
  search_ms?: number;
}

export interface PreraceSnapshot {
  original: PreraceDocument | null;
  current: PreraceDocument | null;
  game_plans: Array<Record<string, unknown>>;
  evolution: Array<Record<string, unknown>>;
  handoff: { status?: string; reasons?: string[] };
  live: Record<string, unknown>;
  operational_promoted?: boolean;
}

export async function fetchPrerace(): Promise<PreraceSnapshot> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace"));
  return parseJson<PreraceSnapshot>(res);
}

export async function calculatePrerace(): Promise<PreraceDocument> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/calculate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  return parseJson<PreraceDocument>(res);
}

export async function submitGameStrategy(body: {
  name: string;
  compounds: string[];
  pit_laps: number[];
  notes: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/game"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseJson(res);
}

export async function fetchPlannerCatalog(): Promise<{
  circuits: Array<{
    track_id: number;
    name: string;
    full_laps: number | null;
    distance_known: boolean;
    in_prior: boolean;
    presets: Record<string, { laps: number; also_accepted: number[]; note?: string | null }>;
  }>;
  default_pit_loss_ms: number;
  time_basis_note: string;
}> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/catalog"));
  return parseJson(res);
}

export async function optimizeStrategy(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/calculate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseJson(res);
}

export async function evaluateStrategy(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/evaluate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseJson(res);
}

export async function fetchLiveStrategy(): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/live"));
  return parseJson(res);
}

export async function fetchSavedStrategies(): Promise<{ strategies: Array<Record<string, unknown>> }> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/library"));
  return parseJson(res);
}

export async function fetchSavedStrategy(id: string): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl(`/api/race-engineer/prerace/library/${id}`));
  return parseJson(res);
}

export async function saveStrategyPlan(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/library"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseJson(res);
}

export async function renameStrategy(id: string, name: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/race-engineer/prerace/library/${id}/rename`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  await parseJson(res);
}

export async function copyStrategy(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/race-engineer/prerace/library/${id}/copy`), { method: "POST" });
  await parseJson(res);
}

export async function deleteStrategy(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/race-engineer/prerace/library/${id}`), { method: "DELETE" });
  await parseJson(res);
}

export async function recalculateStrategy(id: string): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl(`/api/race-engineer/prerace/library/${id}/recalculate`), { method: "POST" });
  return parseJson(res);
}

export async function checkStrategyCompatibility(strategy: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl("/api/race-engineer/prerace/compatibility"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ strategy }),
  });
  return parseJson(res);
}
