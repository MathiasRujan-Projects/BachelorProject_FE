export type TSPoint = Record<string, number | string | null | undefined>;

export interface SeriesResponse {
  session_uid: string;
  vehicle_idx: number;
  vehicle_idx_auto?: boolean;
  time_origin_session_time: number;
  points: TSPoint[];
}

export interface SessionListItem {
  session_uid: string;
  sample_count: number;
  session_time_start: number;
  session_time_end: number;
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
