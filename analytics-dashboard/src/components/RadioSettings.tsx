import { useEffect, useState } from "react";
import {
  cancelTalkbackRegistration,
  fetchEngineerPreferences,
  fetchTalkbackStatus,
  finishTalkbackRegistration,
  previewTalkbackCue,
  saveEngineerPreferences,
  startTalkbackRegistration,
} from "../api/client";
import type { RadioPttSettings, TalkbackDevice, TalkbackStatus } from "../types";

const KEYS: { id: string; label: string }[] = [
  { id: "RIGHT_CTRL", label: "Right Ctrl" },
  { id: "LEFT_CTRL", label: "Left Ctrl" },
  { id: "RIGHT_ALT", label: "Right Alt" },
  { id: "LEFT_ALT", label: "Left Alt" },
  { id: "RIGHT_SHIFT", label: "Right Shift" },
  { id: "LEFT_SHIFT", label: "Left Shift" },
  { id: "SCROLL_LOCK", label: "Scroll Lock" },
  { id: "PAUSE", label: "Pause" },
];

const MIC_LABEL: Record<string, string> = {
  closed: "Closed",
  recording: "Recording",
  processing: "Processing",
  responding: "Responding",
};

function defaultRadio(): RadioPttSettings {
  return {
    configured: false,
    mode: "hold",
    wheel_api: "winmm",
    wheel_index: null,
    wheel_button: null,
    wheel_name: "",
    vendor_id: null,
    product_id: null,
    ptt_key: "RIGHT_CTRL",
    feedback_open: true,
    feedback_close: true,
    record_timeout_s: 20,
  };
}

function explain(code?: string | null): string {
  switch (code) {
    case "no_wheel":
      return "No steering wheel is visible to the voice service.";
    case "service_offline":
      return "The voice service is not running. Start it, then try again.";
    case "recording_active":
      return "The microphone is open. Try again after this transmission.";
    case "timeout":
      return "No new button press was detected before the timer ended.";
    case "missing":
      return "That feedback file is not in the voice service.";
    case "critical":
    case "yielded":
      return "A race-radio call is using the output. The preview was not played.";
    case "busy":
      return "Another sound is still playing. The preview was not played.";
    case "discovery_failed":
      return "Windows did not return the controller list.";
    default:
      return code ? code.split("_").join(" ") : "The voice service could not apply that.";
  }
}

function deviceTitle(device: TalkbackDevice): string {
  const name = device.display_name || device.name || "Controller";
  const id = device.vendor_id && device.product_id
    ? ` · ${device.vendor_id.toString(16).toUpperCase().padStart(4, "0")}:${device.product_id.toString(16).toUpperCase().padStart(4, "0")}`
    : "";
  return `${name}${id}`;
}

export function RadioSettings() {
  const [radio, setRadio] = useState<RadioPttSettings>(defaultRadio);
  const [status, setStatus] = useState<TalkbackStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let gone = false;
    void fetchEngineerPreferences()
      .then((prefs) => {
        if (gone) return;
        setRadio({ ...defaultRadio(), ...(prefs.radio_ptt ?? {}) });
        setLoaded(true);
      })
      .catch((e: unknown) => {
        if (!gone) setError(e instanceof Error ? e.message : "Profile settings could not be loaded.");
      });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    let gone = false;
    const tick = () => {
      void fetchTalkbackStatus()
        .then((next) => {
          if (!gone) setStatus(next);
        })
        .catch(() => {
          if (!gone) setStatus({ service: "offline", detail: "The backend did not answer.", mic_state: "closed", devices: [] });
        });
    };
    tick();
    const timer = window.setInterval(tick, 700);
    return () => {
      gone = true;
      window.clearInterval(timer);
    };
  }, []);

  async function persist(next: RadioPttSettings, note: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const saved = await saveEngineerPreferences({ radio_ptt: { ...next, configured: true } });
      const applied = saved.radio_ptt ?? { ...next, configured: true };
      setRadio(applied);
      if (saved.talkback_pending) setNotice("Saved. It applies when the microphone closes.");
      else if (saved.talkback_applied === false) setNotice("Saved on the profile. The voice service is not running, so it applies the next time that process starts.");
      else setNotice(note);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Settings could not be saved.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onRegister() {
    setError(null);
    setNotice(null);
    try {
      const result = await startTalkbackRegistration(15);
      if (result && "ok" in result && result.ok === false) setError(explain(result.error));
      else setNotice("Press any button on your steering wheel...");
    } catch (e) {
      setError(e instanceof Error ? e.message : explain("service_offline"));
    }
  }

  async function onCancel() {
    setError(null);
    try {
      await cancelTalkbackRegistration();
      setNotice("Button registration cancelled.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Registration could not be cancelled.");
    }
  }

  async function onConfirm() {
    const found = status?.registration?.button;
    if (!found) return;
    const next: RadioPttSettings = {
      ...radio,
      configured: true,
      wheel_api: found.api,
      wheel_index: found.index,
      wheel_button: found.button,
      wheel_name: found.display_name || found.name || radio.wheel_name,
      vendor_id: found.vendor_id ?? null,
      product_id: found.product_id ?? null,
    };
    const saved = await persist(next, `Button ${found.button} is saved.`);
    if (!saved) return;
    try {
      await finishTalkbackRegistration();
    } catch {
      setNotice(`Button ${found.button} is saved. Registration will clear on the next poll.`);
    }
  }

  async function onClear() {
    await persist(
      { ...radio, wheel_button: null, wheel_name: "", wheel_index: null, vendor_id: null, product_id: null },
      "Wheel button cleared. Right Ctrl still talks.",
    );
  }

  async function onPreview(which: "open" | "close") {
    setError(null);
    try {
      const result = await previewTalkbackCue(which);
      if (!result.ok) setError(explain(result.error || result.playback));
      else setNotice(which === "open" ? "Played the microphone-open sound." : "Played the microphone-close sound.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The preview could not be played.");
    }
  }

  const online = status?.service === "online";
  const registration = status?.registration;
  const listening = registration?.state === "listening";
  const detected = registration?.state === "detected" && registration.button;
  const devices = status?.devices ?? [];
  const liveButton = online ? status?.wheel_button : radio.wheel_button;
  const liveName = online ? status?.wheel_name : radio.wheel_name;
  const mic = online ? status?.mic_state || "closed" : "closed";
  const openMissing = online && status?.assets?.open?.present === false;
  const closeMissing = online && status?.assets?.close?.present === false;

  return (
    <div className="radio-settings">
      {!online && (
        <div className="banner banner--bad">
          {status?.detail || "The voice service is not running. Saved settings still apply the next time it starts."}
        </div>
      )}
      {error && <div className="banner banner--bad">{error}</div>}
      {notice && <p className="panel-hint">{notice}</p>}

      <div className="radio-row">
        <span className="radio-label">Microphone</span>
        <span className={`mic-pill mic-pill--${mic}`}>{online ? MIC_LABEL[mic] || mic : "Voice service offline"}</span>
        {online && status?.pending ? <span className="muted">A setting is waiting for this transmission to finish.</span> : null}
      </div>

      <div>
        <span className="radio-label">Input device</span>
        {devices.length === 0 ? (
          <p className="panel-hint">{online ? "No steering wheel is visible to Windows right now." : "Device detection runs inside the voice service."}</p>
        ) : (
          <ul className="radio-devices">
            {devices.map((device) => (
              <li key={`${device.api}-${device.index}`}>
                <strong>{deviceTitle(device)}</strong>
                <span className="muted">
                  {device.api} index {device.index}
                  {device.buttons ? ` · ${device.buttons} buttons` : ""}
                  {device.name && device.display_name && device.name !== device.display_name ? ` · reported as ${device.name}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="radio-row">
        <span className="radio-label">Radio button</span>
        <strong>{liveButton ? `Button ${liveButton}` : "Not assigned"}</strong>
        {liveName ? <span className="muted">{liveName}</span> : null}
        {online && liveButton && status?.wheel_connected === false ? <span className="pref-status pref-status--soon">Wheel disconnected. The keyboard still talks.</span> : null}
      </div>
      <div className="radio-actions">
        {!listening && !detected && (
          <button type="button" className="pill-btn pill-btn--on" disabled={!online || busy} onClick={() => void onRegister()}>
            {liveButton ? "Rebind" : "Register Button"}
          </button>
        )}
        {listening && <span className="radio-prompt">Press any button on your steering wheel... {registration?.remaining_s != null ? `(${registration.remaining_s}s)` : ""}</span>}
        {detected && <span className="radio-prompt">Detected button {detected.button} on {detected.display_name || detected.name || detected.api}.</span>}
        {(listening || detected) && (
          <button type="button" className="pill-btn" onClick={() => void onCancel()}>
            Cancel
          </button>
        )}
        {detected && (
          <button type="button" className="pill-btn pill-btn--on" disabled={busy} onClick={() => void onConfirm()}>
            Confirm
          </button>
        )}
        {liveButton ? (
          <button type="button" className="pill-btn" disabled={busy} onClick={() => void onClear()}>
            Clear binding
          </button>
        ) : null}
      </div>
      {registration?.state === "timeout" && <p className="panel-note">{explain("timeout")}</p>}

      <fieldset className="radio-modes" disabled={!loaded || busy}>
        <legend className="radio-label">Radio mode</legend>
        <label className="pref-check">
          <input
            type="radio"
            name="ptt-mode"
            checked={radio.mode !== "toggle"}
            onChange={() => void persist({ ...radio, mode: "hold" }, "Hold to Talk is active.")}
          />
          Hold to Talk
        </label>
        <label className="pref-check">
          <input
            type="radio"
            name="ptt-mode"
            checked={radio.mode === "toggle"}
            onChange={() => void persist({ ...radio, mode: "toggle" }, "Toggle to Talk is active.")}
          />
          Toggle to Talk
        </label>
      </fieldset>

      <div className="grid grid--3 profile-prefs">
        <label className="field field--stack">
          <span>Keyboard fallback</span>
          <select
            className="input"
            value={radio.ptt_key || "RIGHT_CTRL"}
            disabled={!loaded || busy}
            onChange={(e) => void persist({ ...radio, ptt_key: e.target.value }, "Keyboard shortcut saved.")}
          >
            {KEYS.map((key) => (
              <option key={key.id} value={key.id}>
                {key.label}
              </option>
            ))}
          </select>
          <em className="pref-status">The game still receives this key. Right Ctrl is the default.</em>
        </label>
        <label className="field field--stack">
          <span>Recording timeout</span>
          <input
            className="input input--text"
            type="number"
            min={3}
            max={60}
            step={1}
            value={radio.record_timeout_s}
            disabled={!loaded || busy}
            onChange={(e) => setRadio({ ...radio, record_timeout_s: Number(e.target.value) })}
            onBlur={() => void persist(radio, "Recording timeout saved.")}
          />
          <em className="pref-status">Seconds before the microphone closes on its own.</em>
        </label>
      </div>

      <div className="radio-feedback">
        <label className="pref-check">
          <input
            type="checkbox"
            checked={radio.feedback_open}
            disabled={!loaded || busy}
            onChange={(e) => void persist({ ...radio, feedback_open: e.target.checked }, "Opening sound updated.")}
          />
          Microphone-open sound
        </label>
        <button type="button" className="pill-btn" disabled={!online} onClick={() => void onPreview("open")}>
          Preview open
        </button>
        <label className="pref-check">
          <input
            type="checkbox"
            checked={radio.feedback_close}
            disabled={!loaded || busy}
            onChange={(e) => void persist({ ...radio, feedback_close: e.target.checked }, "Closing sound updated.")}
          />
          Microphone-close sound
        </label>
        <button type="button" className="pill-btn" disabled={!online} onClick={() => void onPreview("close")}>
          Preview close
        </button>
      </div>
      {openMissing && <p className="panel-note">OpenRadio.mp3 is missing from the voice service.</p>}
      {closeMissing && <p className="panel-note">CloseRadio.mp3 is missing from the voice service.</p>}
    </div>
  );
}
