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
