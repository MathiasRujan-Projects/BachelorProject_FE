import { useEffect, useMemo, useState } from "react";
import { useDriverProfile } from "../hooks/useDriverProfile";
import type { DnaDimensionId, DnaEligibleRace } from "../types";
import { formatSessionDate } from "../util/format";
import { AppShell } from "./AppShell";
import { Panel, SectionHead, Stat } from "./Panel";
import { PersonalizedDriverModelPanel } from "./PersonalizedDriverModelPanel";
import { RadioSettings } from "./RadioSettings";
import { RaceEngineerStatus } from "./RaceEngineerStatus";

const DIM_LABEL: Record<DnaDimensionId, string> = {
  aggressiveness: "Aggressiveness",
  smoothness: "Smoothness",
  consistency: "Consistency",
  tyre_management: "Tyre management",
  racecraft: "Racecraft",
  adaptability: "Adaptability",
};

const DIM_ORDER: DnaDimensionId[] = [
  "aggressiveness",
  "smoothness",
  "consistency",
  "tyre_management",
  "racecraft",
  "adaptability",
];

function qualityTone(q?: string): "good" | "warn" | "bad" | undefined {
  if (q === "high" || q === "pass") return "good";
  if (q === "medium" || q === "low" || q === "warn") return "warn";
  if (q === "unavailable" || q === "fail") return "bad";
  return undefined;
}

function DnaBar({
  id,
  score,
  available,
  scale,
  quality,
  unstable,
}: {
  id: DnaDimensionId;
  score: number | null;
  available: boolean;
  scale: string;
  quality?: string;
  unstable?: boolean;
}) {
  const shown = available && score != null;
  const caution = shown && (unstable || quality === "low" || quality === "medium");
  const title = [scale, unstable ? "Unstable under leave-one-race-out." : "", quality && quality !== "high" ? `Quality: ${quality}.` : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="dna-row">
      <span className="dna-row__lab">{DIM_LABEL[id]}</span>
      <div className="dna-bar" title={title}>
        {shown ? <i style={{ width: `${Math.max(0, Math.min(100, score))}%` }} /> : null}
      </div>
      <span className={`dna-row__val mono${caution ? " dna-row__val--warn" : ""}`}>{shown ? score.toFixed(0) : "N/A"}</span>
    </div>
  );
}

export function ProfilePage() {
  const {
    profile,
    races,
    methodology,
    preferences,
    loading,
    generating,
    savingPrefs,
    error,
    prefStatus,
    reload,
    generate,
    savePrefs,
  } = useDriverProfile();

  const [selected, setSelected] = useState<string[]>([]);
  const [voice, setVoice] = useState("male");
  const [style, setStyle] = useState("balanced");
  const [ptt, setPtt] = useState(false);
  const [displayName, setDisplayName] = useState("Player");

  useEffect(() => {
    if (profile?.available && profile.session_uids?.length) {
      setSelected(profile.session_uids);
    }
  }, [profile]);

  useEffect(() => {
    if (!preferences) return;
    setVoice(preferences.voice.value);
    setStyle(preferences.radio_style.value);
    setPtt(preferences.push_to_talk.enabled);
    setDisplayName(preferences.driver_display_name || profile?.driver_display_name || "Player");
  }, [preferences, profile?.driver_display_name]);

  const eligible = races.filter((r) => r.eligible && !r.synthetic);
  const selectedEligible = selected.filter((id) => eligible.some((r) => r.session_uid === id));
  const canGenerate = selectedEligible.length >= 5 && selectedEligible.length <= 7 && !generating;

  const dims = profile?.available ? profile.dimensions : undefined;
  const stats = profile?.statistics;

  const strip = useMemo(
    () => [
      { k: "Archetype", v: profile?.available ? profile.archetype?.primary ?? "—" : "—" },
      { k: "Races", v: profile?.available ? String(profile.n_races ?? "—") : "—", mono: true },
      { k: "Green laps", v: profile?.available ? String(profile.n_valid_laps ?? "—") : "—", mono: true },
      {
        k: "Quality",
        v: profile?.available ? profile.quality?.overall ?? "—" : "—",
      },
    ],
    [profile],
  );

  function toggleRace(race: DnaEligibleRace) {
    if (!race.eligible || race.synthetic) return;
    setSelected((cur) => {
      if (cur.includes(race.session_uid)) return cur.filter((id) => id !== race.session_uid);
      if (cur.length >= 7) return cur;
      return [...cur, race.session_uid];
    });
  }

  async function onGenerate() {
    await generate(selectedEligible, displayName);
  }

  async function onSavePrefs() {
    await savePrefs({
      driver_display_name: displayName,
      voice,
      radio_style: style,
      push_to_talk: ptt,
    });
  }

  return (
    <AppShell view="profile" subtitle="Driver DNA" strip={strip}>
      {loading && <div className="banner">Loading profile…</div>}
      {error && (
        <div className="banner banner--bad">
          {error}
          <button type="button" className="pill-btn" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      )}
      {generating && <div className="banner">Generating Driver DNA from selected races…</div>}

      {!loading && !error && !profile?.available && (
        <div className="empty-state">
          <span className="empty-f1" />
          <h2>No Driver DNA yet</h2>
          <p>Select five to seven real races below and generate a profile from telemetry.</p>
        </div>
      )}

      {profile?.available && (
        <>
          <SectionHead
            title="Driver overview"
            sub="Descriptive measurements of the selected F1 26 races. Not a comparison with other drivers."
          />
          <div className="stats stats--panel">
            <Stat label="Driver" value={profile.driver_display_name ?? "Player"} mono={false} />
            <Stat label="Primary archetype" value={profile.archetype?.primary ?? "—"} mono={false} />
            <Stat label="Generated" value={profile.updated_utc ? formatSessionDate(profile.updated_utc) : "—"} />
            <Stat label="Races" value={profile.n_races ?? "—"} />
            <Stat label="Usable laps" value={profile.n_valid_laps ?? "—"} />
            <Stat label="Quality" value={profile.quality?.overall ?? "—"} tone={qualityTone(profile.quality?.overall)} />
          </div>

          <div className="grid grid--ml">
            <Panel
              title="Driver DNA"
              tag={<span className="panel-tag">0–100 documented scale</span>}
              hint="Unavailable dimensions show N/A, not zero. Hover a bar for the scale."
            >
              {DIM_ORDER.map((id) => {
                const d = dims?.[id];
                return (
                  <DnaBar
                    key={id}
                    id={id}
                    score={d?.presentation_score ?? null}
                    available={Boolean(d?.available)}
                    scale={d?.score_scale || methodology?.score_scales?.[id] || ""}
                    quality={d?.quality}
                    unstable={Boolean(profile.quality?.unstable_dimensions?.includes(id))}
                  />
                );
              })}
            </Panel>

            <Panel title="Driving style" tag={<span className="panel-tag">{profile.archetype?.primary}</span>}>
              <p className="profile-copy">{profile.archetype?.explanation}</p>
              {profile.note ? <p className="panel-hint">{profile.note}</p> : null}
              {profile.quality?.unstable_dimensions?.length ? (
                <p className="panel-note">
                  Unstable with seven races: {profile.quality.unstable_dimensions.join(", ")}. Leave-one-race-out range ≥
                  12.
                </p>
              ) : (
                <p className="panel-hint">Leave-one-race-out did not change the primary archetype.</p>
              )}
              {DIM_ORDER.map((id) => {
                const d = dims?.[id];
                if (!d) return null;
                return (
                  <p key={id} className="profile-dim-note">
                    <strong>{DIM_LABEL[id]}.</strong> {d.available ? d.explanation : "N/A — insufficient evidence."}
                    {d.warning ? ` ${d.warning}` : ""}
                  </p>
                );
              })}
            </Panel>
          </div>

          <SectionHead title="Driver statistics" sub="Facts from the selected races only." />
          <div className="stats stats--panel">
            <Stat label="Recorded laps" value={stats?.n_recorded_laps ?? "—"} />
            <Stat label="Green laps" value={stats?.n_valid_laps ?? "—"} />
            <Stat label="Stints" value={stats?.n_valid_stints ?? "—"} />
            <Stat label="Circuits" value={stats?.n_circuits ?? "—"} />
            <Stat label="Compounds" value={stats?.compounds?.join(", ") ?? "—"} mono={false} />
            <Stat
              label="Pace MAD"
              value={stats?.typical_pace_residual_mad_ms != null ? `${stats.typical_pace_residual_mad_ms} ms` : "—"}
            />
          </div>
        </>
      )}

      <SectionHead
        id="races"
        title="Race selection"
        sub="Choose 5–7 eligible real races. Synthetic sessions cannot be selected. The same selection feeds Driver DNA and the Personalized Driver Model."
      />
      <Panel
        title="Eligible races"
        tag={
          <span className="panel-tag">
            {selectedEligible.length} selected
          </span>
        }
        hint="Generate writes a local JSON profile. It does not change live BOX or tyre calls."
      >
        <ol className="session-list">
          {races.map((r, i) => {
            const on = selected.includes(r.session_uid);
            const locked = r.synthetic || !r.eligible;
            return (
              <li
                key={r.session_uid}
                className={`session-row${on ? " session-row--on" : ""}${locked ? " session-row--locked" : ""}`}
              >
                <span className="session-row__idx mono">{String(i + 1).padStart(2, "0")}</span>
                <div className="session-row__main">
                  <span className="session-row__track">{r.track}</span>
                  <span className="session-row__meta">
                    {formatSessionDate(r.first_seen_at)} · {r.n_green_laps} green laps
                    {r.compounds?.length ? ` · ${r.compounds.join("/")}` : ""}
                  </span>
                </div>
                <span className="session-row__samples mono">{r.n_laps} laps</span>
                <span className={`status-tag status-tag--${r.quality}`}>{r.eligible ? r.quality : r.eligibility_reasons[0] || "ineligible"}</span>
                <div className="session-row__actions">
                  <button
                    type="button"
                    className={`pill-btn${on ? " pill-btn--on" : ""}`}
                    disabled={locked || generating}
                    onClick={() => toggleRace(r)}
                  >
                    {locked ? "Unavailable" : on ? "Selected" : "Select"}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        {races.length === 0 && !loading ? <p className="panel-hint">No races returned. Is the backend running?</p> : null}
        <div className="profile-actions">
          <button type="button" className="pill-btn pill-btn--on" disabled={!canGenerate} onClick={() => void onGenerate()}>
            {generating ? "Generating…" : "Generate / update Driver DNA"}
          </button>
          <span className="muted">
            {selectedEligible.length < 5
              ? `Select ${5 - selectedEligible.length} more eligible race${5 - selectedEligible.length === 1 ? "" : "s"}.`
              : selectedEligible.length > 7
                ? "At most seven races."
                : `${selectedEligible.length} races ready.`}
          </span>
        </div>
      </Panel>

      <PersonalizedDriverModelPanel selectedUids={selectedEligible} races={races} />

      <SectionHead
        id="radio"
        title="Race Engineer"
        sub="Radio settings are stored on this profile and applied by the voice service. They do not change a pit call."
      />
      <Panel title="Radio settings" hint="Register a steering-wheel button here. The keyboard fallback stays available if the wheel drops out.">
        <RadioSettings />
      </Panel>
      <Panel title="Live race state" hint="Read-only. It refreshes every few seconds and does not score a lap.">
        <RaceEngineerStatus />
      </Panel>

      <SectionHead title="Engineer preferences" sub="Stored locally. Status says whether the live engineer uses them." />
      <Panel title="Voice and radio" hint={preferences?.voice.detail}>
        <div className="grid grid--3 profile-prefs">
          <label className="field field--stack">
            <span>Display name</span>
            <input className="input input--text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <label className="field field--stack">
            <span>Engineer voice</span>
            <select className="input" value={voice} onChange={(e) => setVoice(e.target.value)}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
            <em className="pref-status pref-status--soon">Coming soon — recorded clips are one voice</em>
          </label>
          <label className="field field--stack">
            <span>Radio verbosity</span>
            <select className="input" value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="minimal">Minimal</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </select>
            <em className="pref-status">Saved only — live radio still uses importance ≥ 4</em>
          </label>
        </div>
        <label className="pref-check">
          <input type="checkbox" checked={ptt} onChange={(e) => setPtt(e.target.checked)} />
          Push-to-talk preference
          <em className="pref-status">Saved only — PTT is on the Live radio page</em>
        </label>
        <div className="profile-actions">
          <button type="button" className="pill-btn" disabled={savingPrefs} onClick={() => void onSavePrefs()}>
            {savingPrefs ? "Saving…" : "Save preferences"}
          </button>
          {prefStatus ? <span className="muted">{prefStatus}</span> : null}
        </div>
      </Panel>
    </AppShell>
  );
}
