/* Team radio voice + typed questions. The long-lived API key never reaches this file. */
(function () {
  const API = "http://localhost:8000";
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

  function setStatus(text) {
    if (statusFn) statusFn(text);
  }

  function sayVerbatim(line) {
    if (!dc || dc.readyState !== "open" || !line) return;
    dc.send(JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: "Say this to the driver verbatim, then stop: " + line }],
      },
    }));
    dc.send(JSON.stringify({ type: "response.create" }));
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
    if (!dc || dc.readyState !== "open") return;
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
      fetch(`${API}/api/race-engineer/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ driver: driver, engineer: said }),
      }).catch(() => {});
    }
  }

  async function ensureSession() {
    if (dc && dc.readyState === "open") return;
    if (connecting) return connecting;
    connecting = (async () => {
      setStatus("Connecting radio...");
      pc = new RTCPeerConnection();
      audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      pc.ontrack = (event) => {
        audioEl.srcObject = event.streams[0];
      };
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const track = micStream.getAudioTracks()[0];
      track.enabled = false;
      pc.addTrack(track, micStream);
      dc = pc.createDataChannel("oai-events");
      dc.onmessage = (event) => onEvent(event.data);
      dc.onopen = () => setStatus("Radio ready. Hold to talk.");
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
      setStatus("Radio ready. Hold to talk.");
    })();
    try {
      await connecting;
    } finally {
      connecting = null;
    }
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
      if (!track || !dc || dc.readyState !== "open") return;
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
      if (dc && dc.readyState === "open") {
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

  function speakIfRadio(message) {
    if (!message || !message.speak) return;
    if (message.kind !== "lap_radio" && message.kind !== "damage") return;
    if (!dc || dc.readyState !== "open") return;
    const id = message.emitted_utc || message.text;
    if (!id || spoken.has(id)) return;
    spoken.add(id);
    sayVerbatim(message.text || "");
  }

  window.RaceRadio = {
    bindPtt: bindPtt,
    askText: askText,
    speakIfRadio: speakIfRadio,
    setStatusHandler: (fn) => { statusFn = fn; },
    setCardHandler: (fn) => { cardFn = fn; },
  };
})();
