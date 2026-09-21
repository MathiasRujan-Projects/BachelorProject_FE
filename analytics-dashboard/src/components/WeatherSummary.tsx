import type { WeatherChange } from "../types";
import { weatherLabel } from "../util/format";

function lapCaption(lap: number | null | undefined, isFirst: boolean): string {
  if (lap == null || lap <= 0) {
    return isFirst ? "from session start" : "changed before lap 1";
  }
  return isFirst ? `from lap ${lap}` : `changed lap ${lap}`;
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

  if (changes.length <= 1) {
    return (
      <div className="summary-tile">
        <div className="k">Weather</div>
        <div className="v">{changes[0]?.weather_name ?? latest}</div>
      </div>
    );
  }

  return (
    <div className="summary-tile weather-tile">
      <div className="k">Weather</div>
      <div className="v">
        {latest}
        <span className="weather-latest">latest</span>
      </div>
      <ol className="weather-timeline">
        {changes.map((w, i) => (
          <li key={`${w.weather}-${w.session_time}-${i}`}>
            <span className="weather-name">{w.weather_name}</span>
            <span className="weather-lap">{lapCaption(w.lap_from, i === 0)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
