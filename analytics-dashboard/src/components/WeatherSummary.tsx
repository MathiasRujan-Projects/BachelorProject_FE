import type { WeatherChange } from "../types";
import { weatherLabel } from "../util/format";

function lapCaption(lap: number | null | undefined, isFirst: boolean): string {
  if (lap == null || lap <= 0) {
    return isFirst ? "from start" : "before lap 1";
  }
  return isFirst ? `from L${lap}` : `L${lap}`;
}

export function WeatherSummary({
  weather,
  timeline,
}: {
  weather: number;
  timeline?: WeatherChange[] | null;
}) {
  const changes = timeline ?? [];
  const latest = weatherLabel(weather);

  return (
    <div className="weather">
      <span className="stat-k">Weather</span>
      {changes.length <= 1 ? (
        <b className="weather-now">{changes[0]?.weather_name ?? latest}</b>
      ) : (
        <ol className="weather-timeline">
          {changes.map((w, i) => (
            <li key={`${w.weather}-${w.session_time}-${i}`} className={i === changes.length - 1 ? "now" : ""}>
              <span className="weather-name">{w.weather_name}</span>
              <span className="weather-lap mono">{lapCaption(w.lap_from, i === 0)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
