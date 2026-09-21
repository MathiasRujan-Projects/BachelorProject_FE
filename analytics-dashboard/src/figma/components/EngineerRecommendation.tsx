import type { EngineerRecommendation } from "../types";
import { Panel } from "./Panel";

export function EngineerRecommendationPanel({
  rec,
  demo,
}: {
  rec: EngineerRecommendation;
  demo?: boolean;
}) {
  return (
    <Panel title="Engineer recommendation" origin={demo ? "demo" : "live"} className={`figma-rec figma-rec--${rec.kind}`}>
      <p className="figma-rec__title">{rec.title}</p>
      <ul>
        {rec.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Panel>
  );
}
