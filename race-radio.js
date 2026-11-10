/* Team radio voice + typed questions. The long-lived API key never reaches this file. */
(function () {
  const API = "http://localhost:8000";
  // A call older than this is history, not radio: it is shown in the box but never read out.
  const MAX_CALL_AGE_S = 120;
  // A response that never reports "done" must not silence the engineer for the rest of the race.
  const BUSY_TIMEOUT_MS = 25000;
  let pc = null;
  let dc = null;
  let micStream = null;
  let audioEl = null;
  let connecting = null;
  const spoken = new Set();
  let holding = false;
  let armed = false;
  let pendingDriver = "";
  let statusFn = null;
  let cardFn = null;
  let busy = false;
  let busySince = 0;
  const sayQueue = [];
  const pending = new Map();

  let lastStatus = "";
  function setStatus(text) {
    lastStatus = text;
    if (statusFn) statusFn(text);
  }

  function isOpen() {
    return !!dc && dc.readyState === "open";
  }

  function sendNow(line) {
    dc.send(JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: "Say this to the driver verbatim, then stop: " + line }],
      },
    }));
    dc.send(JSON.stringify({ type: "response.create" }));
    busy = true;
    busySince = Date.now();
  }

  function flushQueue() {
    if (!isOpen() || !sayQueue.length) return;
    if (busy && Date.now() - busySince < BUSY_TIMEOUT_MS) return;
    sendNow(sayQueue.shift());
  }

  // Fallback voice: the browser's own speech synthesis. It needs no key and no network, so the
  // engineer is still heard when the OpenAI radio is off (no key, expired key, no connection).
  function speakLocal(line) {
    if (!line || !("speechSynthesis" in window)) return false;
    try {
      const u = new SpeechSynthesisUtterance(line);
      u.lang = "en-GB";
      u.rate = 1.05;
      const voices = window.speechSynthesis.getVoices();
      const v = voices.find((x) => /^en[-_]GB/i.test(x.lang)) || voices.find((x) => /^en/i.test(x.lang));
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function userHasClicked() {
    return !navigator.userActivation || navigator.userActivation.hasBeenActive;
  }

  // One response at a time: a second "response.create" while one is running is rejected by the API
  // and the call is lost. Lines wait their turn instead.
  function sayVerbatim(line) {
    if (!line) return false;
    if (!isOpen()) return speakLocal(line);
    sayQueue.push(line);
    flushQueue();
    return true;
  }

  const handledCalls = new Set();

  async function handleTool(callId) {
    if (!callId || handledCalls.has(callId)) return;
    handledCalls.add(callId);
    let brief = {};
    try {
      const res = await fetch(`${API}/api/race-engineer/brief`);
      if (res.ok) brief = await res.json();
    } catch (_err) {
      brief = { action: null, decision_reason: "Brief unavailable" };
    }
    if (!isOpen()) return;
    dc.send(JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: callId,
        output: JSON.stringify(brief),
      },
    }));
    dc.send(JSON.stringify({ type: "response.create" }));
  }

  function onEvent(raw) {
    let evt;
    try {
      evt = JSON.parse(raw);
    } catch (_err) {
      return;
    }
    const type = evt.type || "";
    if (type === "response.created") {
      busy = true;
      busySince = Date.now();
      return;
    }
    if (type === "response.done") {
      busy = false;
      flushQueue();
      return;
    }
    if (type === "error") {
      busy = false;
      flushQueue();
      return;
    }
    if (type === "response.function_call_arguments.done" && evt.call_id) {
      handleTool(evt.call_id);
      return;
    }
    if (type === "response.output_item.done" && evt.item && evt.item.type === "function_call" && evt.item.call_id) {
      handleTool(evt.item.call_id);
      return;
    }
    if (type === "conversation.item.input_audio_transcription.completed" && evt.transcript) {
      pendingDriver = String(evt.transcript).trim();
      return;
    }
    if ((type === "response.output_audio_transcript.done" || type === "response.audio_transcript.done") && evt.transcript) {
      const said = String(evt.transcript).trim();
      const driver = pendingDriver;
      pendingDriver = "";
      if (cardFn) {
        cardFn({ driver: driver, engineer: said });
      }
      // A call the engineer volunteers is already in the feed; only a conversation is posted back.
      if (driver) {
        fetch(`${API}/api/race-engineer/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ driver: driver, engineer: said }),
        }).catch(() => {});
      }
    }
  }

  // The microphone is only needed to talk. Without it the radio still listens for calls.
  async function openMic() {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const track = micStream.getAudioTracks()[0];
      track.enabled = false;
      pc.addTrack(track, micStream);
      return true;
    } catch (_err) {
      micStream = null;
      pc.addTransceiver("audio", { direction: "recvonly" });
      return false;
    }
  }

  async function ensureSession() {
    if (isOpen()) return;
    if (connecting) return connecting;
    connecting = (async () => {
      setStatus("Connecting radio...");
      pc = new RTCPeerConnection();
      audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      pc.ontrack = (event) => {
        audioEl.srcObject = event.streams[0];
        const play = audioEl.play();
        if (play && play.catch) play.catch(() => {});
      };
      const hasMic = await openMic();
      dc = pc.createDataChannel("oai-events");
      dc.onmessage = (event) => onEvent(event.data);
      dc.onopen = () => {
        setStatus(hasMic ? "Radio ready. Hold to talk." : "Radio on (no microphone: you hear the engineer, you cannot talk).");
        flushQueue();
      };
      dc.onclose = () => {
        busy = false;
        setStatus("Talk link closed. Hold to talk to reconnect. Engineer calls still play.");
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await new Promise((resolve) => {
        if (pc.iceGatheringState === "complete") {
          resolve();
          return;
        }
        const check = () => {
          if (pc.iceGatheringState === "complete") {
            pc.removeEventListener("icegatheringstatechange", check);
            resolve();
          }
        };
        pc.addEventListener("icegatheringstatechange", check);
        setTimeout(resolve, 1500);
      });
      const res = await fetch(`${API}/api/race-engineer/realtime/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: pc.localDescription.sdp,
      });
      if (!res.ok) {
        let detail = "Voice radio unavailable. You can still type a question.";
        try {
          const err = await res.json();
          if (err && err.detail) detail = String(err.detail);
        } catch (_err) { /* keep default */ }
        setStatus(detail);
        throw new Error(detail);
      }
      const answer = await res.text();
      await pc.setRemoteDescription({ type: "answer", sdp: answer });
    })();
    try {
      await connecting;
    } finally {
      connecting = null;
    }
  }

  // Browsers only allow sound after a click or key press. The first one anywhere on the page
  // brings the radio up, so the engineer is heard without having to hold the talk button first.
  let gestureArmed = false;
  function armOnGesture() {
    if (gestureArmed) return;
    gestureArmed = true;
    const go = () => {
      gestureArmed = false;
      document.removeEventListener("pointerdown", go, true);
      document.removeEventListener("keydown", go, true);
      // The recorded radio needs no connection, only a page that has had a click.
      // The OpenAI voice (talking to the engineer) connects when the talk button is held.
      setStatus("Radio on. Hold to talk to the engineer.");
      // Whatever was said while the page was silent, still inside its time limit, is said now.
      Array.from(pending.values()).forEach((m) => speakIfRadio(m));
    };
    document.addEventListener("pointerdown", go, true);
    document.addEventListener("keydown", go, true);
  }

  function bindPtt(button) {
    if (!button) return;
    const start = async (event) => {
      event.preventDefault();
      holding = true;
      try {
        await ensureSession();
      } catch (_err) {
        holding = false;
        return;
      }
      if (!holding) return;
      const track = micStream && micStream.getAudioTracks()[0];
      if (!track || !isOpen()) {
        if (!track) setStatus("No microphone: allow it in the browser to talk.");
        return;
      }
      dc.send(JSON.stringify({ type: "input_audio_buffer.clear" }));
      track.enabled = true;
      armed = true;
      button.classList.add("is-live");
      setStatus("Talking...");
    };
    const stop = () => {
      holding = false;
      if (!armed) return;
      armed = false;
      const track = micStream && micStream.getAudioTracks()[0];
      if (track) track.enabled = false;
      button.classList.remove("is-live");
      if (isOpen()) {
        dc.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
        dc.send(JSON.stringify({ type: "response.create" }));
        setStatus("Engineer...");
      }
    };
    button.addEventListener("pointerdown", (event) => {
      try {
        button.setPointerCapture(event.pointerId);
      } catch (_err) { /* pointer capture is optional */ }
      start(event);
    });
    button.addEventListener("pointerup", stop);
    button.addEventListener("pointercancel", stop);
  }

  async function askText(text) {
    const res = await fetch(`${API}/api/race-engineer/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (data.engineer) sayVerbatim(data.engineer);
    return data;
  }

  function ageSeconds(message) {
    const raw = String(message.emitted_utc || "").replace(" UTC", "Z").replace(" ", "T");
    const t = Date.parse(raw);
    return Number.isFinite(t) ? (Date.now() - t) / 1000 : 0;
  }

  function speakIfRadio(message) {
    if (!message || !message.speak) return;
    if (message.kind !== "lap_radio" && message.kind !== "damage" && message.kind !== "track") return;
    const id = message.emitted_utc || message.text;
    if (!id || spoken.has(id)) return;
    if (ageSeconds(message) > MAX_CALL_AGE_S) {
      spoken.add(id);
      return;
    }
    if (!isOpen() && !userHasClicked()) {
      // The browser blocks sound until the page has had a click: wait for it, and say so.
      setStatus("Click anywhere on the page to hear the engineer.");
      pending.set(id, message);
      armOnGesture();
      return;
    }
    pending.delete(id);
    const clips = Array.isArray(message.clips) ? message.clips : [];
    if (clips.length) {
      // The recorded ElevenLabs radio says it. If a line is missing, the text voice takes over.
      spoken.add(id);
      playRecorded(clips).then((ok) => {
        if (!ok) sayVerbatim(message.text || "");
      });
      return;
    }
    if (sayVerbatim(message.text || "")) spoken.add(id);
  }

  // Recorded radio (ElevenLabs-Radio): the backend assembles the lines into one WAV, no API key.
  // Transmissions play one after the other, never over each other.
  let audioChain = Promise.resolve();
  function playRecorded(clips) {
    const job = audioChain.then(async () => {
      try {
        const res = await fetch(`${API}/api/radio/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan: clips }),
        });
        if (!res.ok) return false;
        const url = URL.createObjectURL(await res.blob());
        const player = new Audio(url);
        await new Promise((resolve, reject) => {
          player.onended = resolve;
          player.onerror = () => reject(new Error("audio"));
          player.play().catch(reject);
        });
        URL.revokeObjectURL(url);
        return true;
      } catch (_err) {
        return false;
      }
    });
    audioChain = job;
    return job;
  }

  window.RaceRadio = {
    bindPtt: bindPtt,
    askText: askText,
    speakIfRadio: speakIfRadio,
    enable: () => ensureSession(),
    isOn: isOpen,
    setStatusHandler: (fn) => { statusFn = fn; if (lastStatus) fn(lastStatus); },
    setCardHandler: (fn) => { cardFn = fn; },
  };

  // Ready for the first click as soon as the page loads.
  armOnGesture();
  setStatus("Radio off: click anywhere on the page to hear the engineer.");
})();
