export type TSPoint = Record<string, number | string | null | undefined>;

export interface SeriesResponse {
  session_uid: string;
  vehicle_idx: number;
  vehicle_idx_auto?: boolean;
  time_origin_session_time: number;
  points: TSPoint[];
}

export type RaceEventKind =
  | "yellow"
  | "safety_car"
  | "virtual_safety_car"
  | "formation_safety_car"
  | "red_flag"
  | "lights_out"
  | "restart"
  | "chequered"
  | "penalty";

export interface RaceEventPeriod {
  kind: RaceEventKind;
  start: number;
  end: number;
  lap?: number | null;
  label: string;
}

export interface RaceEventMarker {
  kind: RaceEventKind;
  t: number;
  label: string;
  lap?: number | null;
}

export interface RaceEventsResponse {
  session_uid: string;
  vehicle_idx: number;
  vehicle_idx_auto?: boolean;
  periods: RaceEventPeriod[];
  markers: RaceEventMarker[];
}

export interface SessionListItem {
  session_uid: string;
  sample_count: number;
  session_time_start: number;
  session_time_end: number;
  track_id?: number;
  track_name?: string;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  session_type?: number;
  session_type_name?: string;
  total_laps_configured?: number;
  status?: string;
}

export interface WeatherChange {
  weather: number;
  weather_name: string;
  lap_from: number | null;
  session_time: number;
}

export interface SummaryResponse {
  session_uid: string;
  vehicle_idx: number;
  vehicle_idx_auto?: boolean;
  track_name: string;
  track_id: number;
  track_length_m: number;
  total_laps_configured: number;
  weather: number;
  weather_timeline?: WeatherChange[];
  track_temperature_c: number;
  air_temperature_c: number;
  max_lap_number_seen: number;
  pit_stops_end: number;
  best_lap_ms: number | null;
  average_lap_ms: number | null;
  fastest_lap_number: number | null;
  tyre_wear_rate_avg_per_hour: number | null;
  fuel_used_per_lap_kg_approx: number | null;
  pit_stops: number;
  ers_deploy_mode_counts: Record<string, number>;
}

export type ReadinessStatus = "pass" | "warn" | "fail";

export interface ReadinessCheck {
  id: string;
  label: string;
  status: ReadinessStatus;
  detail: string;
  model_relevance: string;
}

export interface SessionMlReadiness {
  session_uid: string;
  vehicle_idx: number;
  vehicle_idx_auto?: boolean;
  overall: ReadinessStatus;
  headline: string;
  track_name: string;
  track_id: number;
  session_type: number;
  session_type_name: string;
  first_seen_at: string | null;
  status: string | null;
  metrics: {
    duration_s: number;
    driver_input_rows: number;
    sample_hz: number;
    timed_laps: number;
    max_lap_seen: number;
    total_laps_configured: number;
    pit_stops: number;
    max_tyre_age_laps: number;
    compounds: string[];
    wear_start_pct: number | null;
    wear_end_pct: number | null;
    wear_delta_pct: number | null;
    fuel_start_kg: number | null;
    fuel_end_kg: number | null;
    fuel_used_kg: number | null;
    weather: number;
    weather_timeline?: WeatherChange[];
    track_temperature_c: number;
    air_temperature_c: number;
  };
  checks: ReadinessCheck[];
}

export interface CorpusTrack {
  track_id: number;
  track_name: string;
  session_count: number;
}

export interface CorpusMlReadiness {
  overall: ReadinessStatus;
  headline: string;
  session_count: number;
  track_count: number;
  target_tracks: number;
  timed_laps: number;
  sessions_with_pits: number;
  tracks: CorpusTrack[];
  checks: ReadinessCheck[];
  sessions: SessionListItem[];
}

export type DnaDimensionId =
  | "aggressiveness"
  | "smoothness"
  | "consistency"
  | "tyre_management"
  | "racecraft"
  | "adaptability";

export interface DnaDimension {
  id: DnaDimensionId;
  available: boolean;
  presentation_score: number | null;
  score_scale: string;
  raw: Record<string, unknown>;
  quality: string;
  n_sessions: number;
  explanation: string;
  warning?: string | null;
}

export interface DriverProfile {
  available: boolean;
  reason?: string;
  schema_version?: string;
  methodology_version?: string;
  profile_id?: string;
  driver_display_name?: string;
  created_utc?: string;
  updated_utc?: string;
  session_uids?: string[];
  races?: Array<{
    session_uid: string;
    track: string;
    first_seen_at?: string | null;
    n_green_laps?: number;
    n_stints?: number;
    compounds?: string[];
  }>;
  n_races?: number;
  n_valid_laps?: number;
  n_valid_stints?: number;
  circuit_coverage?: string[];
  dimensions?: Record<DnaDimensionId, DnaDimension>;
  archetype?: {
    primary: string;
    secondary: string[];
    evidence: Record<string, number | null>;
    separation: number | null;
    explanation: string;
  };
  quality?: {
    overall: string;
    missing_dimensions: string[];
    stability_archetype_changed: boolean;
    unstable_dimensions: string[];
  };
  warnings?: string[];
  stability?: {
    archetype_changed: boolean;
    influential_races: string[];
    unstable_dimensions: string[];
    score_ranges: Record<string, { min: number | null; max: number | null; range: number | null }>;
  };
  statistics?: {
    n_races: number;
    n_valid_laps: number;
    n_recorded_laps: number;
    n_valid_stints: number;
    circuits: string[];
    n_circuits: number;
    compounds: string[];
    typical_pace_residual_mad_ms: number | null;
  };
  live_strategy_affected?: boolean;
  note?: string;
}

export interface DnaEligibleRace {
  session_uid: string;
  track: string;
  first_seen_at: string | null;
  n_laps: number;
  n_green_laps: number;
  n_stints: number;
  compounds: string[];
  eligible: boolean;
  eligibility_reasons: string[];
  quality: string;
  synthetic: boolean;
  sc_laps: number;
  gap_coverage: number;
}

export interface EngineerPreferences {
  schema_version: string;
  updated_utc: string;
  driver_display_name: string;
  voice: { value: string; allowed: string[]; status: string; detail: string };
  radio_style: { value: string; allowed: string[]; status: string; detail: string };
  push_to_talk: { enabled: boolean; status: string; detail: string };
  radio_ptt?: RadioPttSettings;
  live_engineer_affected: boolean;
  talkback_applied?: boolean;
  talkback_pending?: boolean;
}

export interface RadioPttSettings {
  configured: boolean;
  mode: "hold" | "toggle" | string;
  wheel_api: string;
  wheel_index: number | null;
  wheel_button: number | null;
  wheel_name: string;
  vendor_id: number | null;
  product_id: number | null;
  ptt_key: string;
  feedback_open: boolean;
  feedback_close: boolean;
  record_timeout_s: number;
  status?: string;
  detail?: string;
}

export interface TalkbackDevice {
  api: string;
  index: number;
  name: string;
  display_name?: string;
  vendor_id?: number | null;
  product_id?: number | null;
  buttons?: number;
  down?: Array<number | string>;
}

export interface TalkbackStatus {
  service: "online" | "offline" | string;
  detail?: string;
  mic_state?: "closed" | "recording" | "processing" | "responding" | string;
  mode?: string;
  wheel_connected?: boolean | null;
  ptt_key?: string;
  wheel_button?: number | null;
  wheel_name?: string;
  wheel_api?: string;
  wheel_index?: number | null;
  feedback_open?: boolean;
  feedback_close?: boolean;
  record_timeout_s?: number;
  pending?: boolean;
  devices?: TalkbackDevice[];
  registration?: {
    state: string;
    remaining_s?: number | null;
    button?: {
      api: string;
      index: number;
      button: number;
      name?: string;
      display_name?: string;
      vendor_id?: number | null;
      product_id?: number | null;
    } | null;
    error?: string | null;
  };
  assets?: {
    open?: { present?: boolean; filename?: string };
    close?: { present?: boolean; filename?: string };
  };
}

export interface PdmParameterBlock {
  slope_fallback_ms?: number | null;
  slope_identifiable?: boolean;
  slope_n_stints?: number;
  slope_unit?: string;
  wear_fallback_pct?: number | null;
  wear_identifiable?: boolean;
  wear_n_laps?: number;
  wear_unit?: string;
  fuel_rate_kg?: number | null;
  fuel_identifiable?: boolean;
  fuel_n_laps?: number;
  fuel_unit?: string;
  residual_mad_ms?: number | null;
  residual_mad_identifiable?: boolean;
  coverage?: { compounds?: string[]; green_laps_by_compound?: Record<string, number> };
  train_tracks?: string[];
  n_green?: number;
}

export interface PdmQuality {
  overall?: string;
  missing_or_unidentifiable?: string[];
  validation_status?: string;
  production_ready?: boolean;
}

export interface PdmActivation {
  available: boolean;
  active_model_id?: string | null;
  reason: string;
  shadow_only?: boolean;
}

export interface PdmModelSummary {
  model_id: string;
  kind?: string;
  created_utc?: string;
  n_races?: number;
  session_uids?: string[];
  tracks?: string[];
  quality?: string;
  label?: string;
  data_fingerprint?: string;
}

export interface PdmModel {
  model_id: string;
  schema_version?: string;
  kind?: string;
  label?: string;
  created_utc?: string;
  session_uids?: string[];
  n_races?: number;
  tracks?: string[];
  data_fingerprint?: string;
  parameters?: PdmParameterBlock;
  quality?: PdmQuality;
  dna_scores_used?: boolean;
  live_strategy_affected?: boolean;
  shadow_eligible?: boolean;
  activation_eligible?: boolean;
  activation_reason?: string;
  note?: string;
  activation?: PdmActivation;
  races?: Array<{
    session_uid: string;
    track?: string | null;
    n_green_laps?: number;
    compounds?: string[];
  }>;
}

export interface PdmRegistry {
  models: PdmModelSummary[];
  selected_model_id: string | null;
  activation: PdmActivation;
  min_races: number;
  max_races: number;
  kind: string;
}

export interface PdmSelected {
  selected_model_id: string | null;
  model: PdmModelSummary | null;
  prior_source: string;
  activation: PdmActivation;
  live_strategy_affected: boolean;
}

export interface PdmTraceRow {
  available: boolean;
  lap_number: number;
  historical_slope_ms?: number;
  current_stint_slope_ms?: number | null;
  effective_blended_slope_ms?: number;
  slope_prior_weight_laps?: number;
  slope_live_weight_laps?: number;
  usable_stint_laps?: number;
  wear_source?: string;
  fuel_source?: string;
  fallback_reason?: string | null;
}

export interface DnaMethodology {
  schema_version: string;
  methodology_version: string;
  dimensions: DnaDimensionId[];
  score_scales: Record<string, string>;
  archetypes: string[];
  min_races: number;
  max_races: number;
  markdown: string;
  live_strategy_affected: boolean;
}
