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

  // Automatic lap, damage, and track lines never use speechSynthesis or sayVerbatim.
  // The browser voice is not an engineer voice. Recorded clips or the configured
  // ElevenLabs voice play; otherwise the line stays silent. speakLocal is the
  // guard and always refuses, so the OS voice cannot be used for automatic radio.
  function speakLocal(_line) {
    return false;
  }

  function userHasClicked() {
    return !navigator.userActivation || navigator.userActivation.hasBeenActive;
  }

  // One response at a time: a second "response.create" while one is running is rejected by the API
  // and the call is lost. Lines wait their turn instead.
  function sayVerbatim(line) {
    if (!line || !isOpen()) return false;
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
    button.addEventListener("click", (event) => {
      event.preventDefault();
      setStatus("Hold the steering-wheel radio button. The question and the reply show up here.");
    });
  }

  async function askText(text) {
    const res = await fetch(`${API}/api/race-engineer/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (data.engineer && data.speak !== false) sayVerbatim(data.engineer);
    return data;
  }

  function ageSeconds(message) {
    const raw = String(message.emitted_utc || "").replace(" UTC", "Z").replace(" ", "T");
    const t = Date.parse(raw);
    return Number.isFinite(t) ? (Date.now() - t) / 1000 : 0;
  }

  function speakIfRadio(message) {
    if (!message || !message.speak) return Promise.resolve(false);
    // Automatic lap, damage, and track lines never use speechSynthesis or sayVerbatim.
    if (message.kind !== "lap_radio" && message.kind !== "damage" && message.kind !== "track") {
      return Promise.resolve(false);
    }
    const id = message.event_id || message.emitted_utc || message.text;
    if (!id || spoken.has(id)) return Promise.resolve(false);
    if (ageSeconds(message) > MAX_CALL_AGE_S) {
      spoken.add(id);
      reportPlayback(message, "skipped");
      return Promise.resolve(false);
    }
    if (!isOpen() && !userHasClicked()) {
      setStatus("Click anywhere on the page to hear the engineer.");
      pending.set(id, message);
      armOnGesture();
      return Promise.resolve(false);
    }
    pending.delete(id);
    // Mark the id before the claim request. A poll that returns the same feed
    // row again must not start a second player while this one is in flight.
    spoken.add(id);
    const action = String(message.action || "").toUpperCase();
    const urgent = Number(message.importance) >= 5 || action === "BOX" || message.kind === "damage" || message.kind === "track";
    const priority = urgent ? 40 : 15;
    return claimEvent(message).then((ticket) => {
      if (!ticket || ticket.granted !== true) {
        reportPlayback(message, "skipped");
        return false;
      }
      return revalidate(message).then((check) => {
        if (check && check.play === false) {
          reportPlayback(message, "skipped");
          return false;
        }
        const clips = Array.isArray(message.clips) ? message.clips : [];
        // Recorded clips, or the configured engineer voice for a dynamic line.
        // A missing clip goes through speakLocal, which refuses the OS voice.
        const play = clips.length
          ? playRecorded(clips, message, priority)
          : (message.dynamic ? playDynamic(message, priority) : Promise.resolve(speakLocal(message.text)));
        return play.then((ok) => {
          if (ok !== true && ok !== "played") {
            reportPlayback(message, "failed");
            setStatus("Engineer audio failed. The line is in Team Radio.");
          }
          return ok;
        });
      });
    });
  }

  function reportPlayback(message, playback) {
    if (!message || !message.event_id) return;
    fetch(`${API}/api/radio/playback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: message.event_id, playback: playback, renderer: "browser" }),
    }).catch(() => {});
  }

  // Fail closed. A failed response or a network error used to resolve
  // {granted: true}, so this page played a line the backend was also playing.
  function claimEvent(message) {
    const eventId = message.event_id || message.emitted_utc || message.text;
    if (!eventId) return Promise.resolve({ granted: false });
    return fetch(`${API}/api/radio/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_id: eventId,
        owner: "browser",
        producer: "browser",
        session_uid: message.session_uid,
        lap_number: message.lap_number,
        kind: message.kind,
        action: message.action,
        text: message.text,
      }),
    }).then((res) => {
      if (!res || !res.ok) return { granted: false };
      return res.json();
    }).then((data) => (data && data.granted === true ? data : { granted: false })).catch(() => ({ granted: false }));
  }

  function revalidate(message) {
    if (!message || !message.event_id) return Promise.resolve({ play: true });
    return fetch(`${API}/api/radio/revalidate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: message.event_id }),
    }).then((res) => (res.ok ? res.json() : { play: true })).catch(() => ({ play: true }));
  }

  function releaseSpeaker(claim) {
    if (!claim || !claim.generation) return Promise.resolve();
    return fetch(`${API}/api/radio/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner: "browser", generation: claim.generation }),
    }).then(() => {}).catch(() => {});
  }

  function rememberRelease(claim) {
    let pendingRelease = null;
    return () => {
      if (!pendingRelease) pendingRelease = releaseSpeaker(claim);
      return pendingRelease;
    };
  }

  // Error, abort, and a rejected play() must all settle. A promise that stays
  // pending would hold audioChain, and every later line would wait forever.
  function playAudio(player) {
    let finish = () => {};
    const done = new Promise((resolve) => {
      let settled = false;
      finish = (state) => {
        if (settled) return;
        settled = true;
        resolve(state);
      };
      player.onended = () => finish("played");
      player.onerror = () => finish("failed");
      const onAbort = () => finish("failed");
      player.onabort = onAbort;
      if (typeof player.addEventListener === "function") player.addEventListener("abort", onAbort);
      try {
        const started = player.play();
        if (started && typeof started.catch === "function") started.catch(() => finish("failed"));
      } catch (_err) {
        finish("failed");
      }
    });
    return { done: done, finish: finish };
  }

  function playDynamic(message, priority) {
    const job = audioChain.then(async () => {
      const claim = await claimSpeaker(priority || 15, 20);
      if (!claim) return "denied";
      let url = "";
      const release = rememberRelease(claim);
      try {
        const res = await fetch(`${API}/api/radio/speak`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: message.text || "", event_id: message.event_id }),
        });
        if (!res.ok) return "failed";
        url = URL.createObjectURL(await res.blob());
        const player = new Audio(url);
        reportPlayback(message, "playing");
        const playback = playAudio(player);
        const finished = await playback.done;
        reportPlayback(message, finished === "played" ? "played" : "failed");
        return finished === "played";
      } catch (_err) {
        return "failed";
      } finally {
        if (url) {
          try { URL.revokeObjectURL(url); } catch (_err) { /* already revoked */ }
        }
        await release();
      }
    }).catch(() => false);
    audioChain = job;
    return job;
  }

  function speakClaimed(line, priority) {
    return claimSpeaker(priority, 12).then((claim) => {
      if (!claim) return false;
      // sayVerbatim is the realtime session, used only when the driver asked.
      // If it cannot take the line, the speaker claim must not stay held.
      if (!sayVerbatim(line)) {
        releaseSpeaker(claim);
        return false;
      }
      if (!claim.generation) return true;
      const watch = setInterval(async () => {
        try {
          const owner = await fetch(`${API}/api/radio/owner`);
          const data = owner.ok ? await owner.json() : {};
          if (data.generation && data.generation !== claim.generation) {
            clearInterval(watch);
            releaseSpeaker(claim);
          }
        } catch (_err) { /* the claim expires on its own */ }
      }, 200);
      setTimeout(() => {
        clearInterval(watch);
        releaseSpeaker(claim);
      }, 12000);
      return true;
    });
  }

  // Recorded radio (ElevenLabs-Radio): the backend assembles the lines into one WAV, no API key.
  // Transmissions play one after the other, never over each other.
  let audioChain = Promise.resolve();
  async function claimSpeaker(priority, seconds) {
    try {
      const res = await fetch(`${API}/api/radio/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner: "browser", priority: priority, seconds: seconds }),
      });
      if (!res.ok) return res.status === 404 ? { granted: true, generation: null } : null;
      const data = await res.json();
      return data && data.granted ? data : null;
    } catch (_err) {
      return null;
    }
  }

  function playRecorded(clips, message, priority) {
    const job = audioChain.then(async () => {
      const claim = await claimSpeaker(priority || 15, 30);
      if (!claim) {
        if (message && message.event_id) {
          fetch(`${API}/api/radio/playback`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ event_id: message.event_id, playback: "skipped" }),
          }).catch(() => {});
        }
        return "denied";
      }
      let watch = null;
      let url = "";
      const release = rememberRelease(claim);
      try {
        const res = await fetch(`${API}/api/radio/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan: clips }),
        });
        // A failed render used to return here and leave the speaker claim held,
        // so the next equal-priority line was denied. finally releases it.
        if (!res.ok) return false;
        url = URL.createObjectURL(await res.blob());
        const player = new Audio(url);
        if (message && message.event_id) {
          fetch(`${API}/api/radio/playback`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ event_id: message.event_id, playback: "playing" }),
          }).catch(() => {});
        }
        const playback = playAudio(player);
        if (claim.generation) {
          watch = setInterval(async () => {
            try {
              const owner = await fetch(`${API}/api/radio/owner`);
              const data = owner.ok ? await owner.json() : {};
              if (data.generation && data.generation !== claim.generation) {
                try { player.pause(); } catch (_err) { /* already stopped */ }
                playback.finish("interrupted");
              }
            } catch (_err) { /* keep playing until the clip ends */ }
          }, 200);
        }
        const finished = await playback.done;
        if (message && message.event_id) {
          fetch(`${API}/api/radio/playback`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ event_id: message.event_id, playback: finished }),
          }).catch(() => {});
        }
        return finished === "played";
      } catch (_err) {
        return false;
      } finally {
        if (watch) clearInterval(watch);
        if (url) {
          try { URL.revokeObjectURL(url); } catch (_err) { /* already revoked */ }
        }
        await release();
      }
    }).catch(() => false);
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
