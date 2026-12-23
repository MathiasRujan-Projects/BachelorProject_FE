/* Team radio voice + typed questions. The long-lived API key never reaches this file. */
(function () {
  const API = "http://localhost:8000";
  const MAX_CALL_AGE_S = 120;
  const PRIORITY_CRITICAL = 40;
  const PRIORITY_URGENT = 30;
  const PRIORITY_TALKBACK = 20;
  const PRIORITY_COMMENTARY = 15;
  const RADIO_KINDS = new Set(["lap_radio", "damage", "track", "talkback", "talkback_ack"]);
  const SPOKEN_STORAGE_KEY = "raceRadioSpokenEventIds";
  const PLAYBACK_RETRY_MAX = 2;
  const PLAYBACK_RETRY_MS = [450, 900];

  const spoken = new Set();
  const talkbackAnswerAudioStarted = new Set();
  const claimDeniedSession = new Set();
  const dynamicSpeakPrefetch = new Map();
  const inflightPlayback = new Map();
  const playbackInFlight = new Set();
  let activeRadioEventId = null;

  function abortDynamicSpeakPrefetches() {
    dynamicSpeakPrefetch.forEach((ctrl) => {
      try {
        ctrl.abort();
      } catch (_err) { /* already aborted */ }
    });
    dynamicSpeakPrefetch.clear();
  }

  function rememberSpeakTerminalDeny(message, status) {
    if (status === 409 && message && message.event_id) {
      claimDeniedSession.add(String(message.event_id));
    }
  }

  function loadSpokenFromSession() {
    try {
      if (typeof sessionStorage === "undefined") return;
      const raw = sessionStorage.getItem(SPOKEN_STORAGE_KEY);
      if (!raw) return;
      const ids = JSON.parse(raw);
      if (!Array.isArray(ids)) return;
      ids.forEach((id) => spoken.add(String(id)));
    } catch (_err) { /* private mode or corrupt */ }
  }

  function persistSpokenEventId(eventId) {
    if (!eventId) return;
    const id = String(eventId);
    spoken.add(id);
    try {
      if (typeof sessionStorage === "undefined") return;
      const raw = sessionStorage.getItem(SPOKEN_STORAGE_KEY);
      let ids = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(ids)) ids = [];
      if (!ids.includes(id)) {
        ids.push(id);
        sessionStorage.setItem(SPOKEN_STORAGE_KEY, JSON.stringify(ids));
      }
    } catch (_err) { /* private mode */ }
  }

  function rememberFeedPermanent(message) {
    if (message && message.event_id) persistSpokenEventId(message.event_id);
    else {
      const id = dedupeId(message);
      if (id) spoken.add(id);
    }
  }

  function playbackCommitted(message) {
    if (message && message.event_id && spoken.has(String(message.event_id))) return true;
    const id = dedupeId(message);
    return !!(id && spoken.has(id));
  }

  function markPlaybackStarted(message) {
    if (!message || !message.event_id) return;
    const id = String(message.event_id);
    persistSpokenEventId(id);
    claimDeniedSession.delete(id);
    if (message.kind === "talkback") talkbackAnswerAudioStarted.add(id);
    activeRadioEventId = id;
  }

  function waitPlaybackBackoff(attempt) {
    const ms = PLAYBACK_RETRY_MS[attempt] || PLAYBACK_RETRY_MS[PLAYBACK_RETRY_MS.length - 1];
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function mayRetryPlayback(message, attempt) {
    if (attempt >= PLAYBACK_RETRY_MAX) return false;
    if (!hasValidEmittedUtc(message) || ageSeconds(message) > MAX_CALL_AGE_S) return false;
    return true;
  }

  function feedPlaybackBlocked(message) {
    const state = String((message && message.playback) || "").toLowerCase();
    return state === "interrupted";
  }

  function isPlayableKind(message) {
    if (RADIO_KINDS.has(message.kind)) return true;
    const explicit = Number(message.priority);
    const computed = linePriority(message);
    const effective = Number.isFinite(explicit) ? Math.max(computed, explicit) : computed;
    if (effective >= PRIORITY_URGENT) {
      console.log("[RaceRadio] urgent unknown kind:", message.kind, "priority", effective, message.event_id || "");
      return true;
    }
    return false;
  }

  function resolvePriority(message) {
    const computed = linePriority(message);
    const explicit = Number(message.priority);
    if (Number.isFinite(explicit)) return Math.max(computed, explicit);
    return computed;
  }

  function linkedAnswerEventId(message) {
    const ctx = message && message.context;
    if (!ctx || !ctx.answer_event_id) return "";
    return String(ctx.answer_event_id);
  }

  function talkbackAnswerAudioActive(answerEventId) {
    return !!(answerEventId && talkbackAnswerAudioStarted.has(answerEventId));
  }

  function shouldDropTalkbackAck(message) {
    if (!message || message.kind !== "talkback_ack") return false;
    return talkbackAnswerAudioActive(linkedAnswerEventId(message));
  }

  loadSpokenFromSession();
  let statusFn = null;
  let cardFn = null;
  let liveStatusTimer = null;
  let pttButton = null;
  let pttGetText = null;
  let pttHolding = false;

  let lastStatus = "";
  function setStatus(text) {
    lastStatus = text;
    if (statusFn) statusFn(text);
  }

  function userHasClicked() {
    return !navigator.userActivation || navigator.userActivation.hasBeenActive;
  }

    // Automatic lap, damage, track, and talkback lines never use speechSynthesis.
  function speakLocal(_line) {
    return false;
  }

  function hasValidEmittedUtc(message) {
    const raw = String((message && message.emitted_utc) || "")
      .replace(" UTC", "Z")
      .replace(" ", "T")
      .trim();
    if (!raw) return false;
    return Number.isFinite(Date.parse(raw));
  }

  function ageSeconds(message) {
    if (!hasValidEmittedUtc(message)) return Infinity;
    const raw = String(message.emitted_utc).replace(" UTC", "Z").replace(" ", "T");
    const t = Date.parse(raw);
    return Number.isFinite(t) ? (Date.now() - t) / 1000 : Infinity;
  }

  function dedupeId(message) {
    if (message && message.event_id) return String(message.event_id);
    if (message && message.emitted_utc) return String(message.emitted_utc);
    if (message && message.text) return String(message.text);
    return "";
  }

  function linePriority(message) {
    if (message.kind === "talkback" || message.kind === "talkback_ack") return PRIORITY_TALKBACK;
    const action = String(message.action || "").toUpperCase();
    const kind = message.kind;
    const importance = Number(message.importance) || 0;
    if (importance >= 5 || action === "BOX" || kind === "damage" || kind === "track") {
      return PRIORITY_CRITICAL;
    }
    if (importance >= 3) return PRIORITY_URGENT;
    return PRIORITY_COMMENTARY;
  }

  const pending = new Map();

  // —— RadioAudioBus: one player, priority queue, preemption ——
  let busPump = Promise.resolve();
  let busQueue = [];
  let busSeq = 0;
  let activePlayer = null;
  let activeFinish = null;
  let activePriority = 0;
  let activeAbort = null;
  let activeOwnerWatch = null;

  function stopActivePlayback(outcome) {
    if (activeOwnerWatch) {
      clearInterval(activeOwnerWatch);
      activeOwnerWatch = null;
    }
    if (activePlayer) {
      try {
        activePlayer.pause();
      } catch (_err) { /* already stopped */ }
      activePlayer = null;
    }
    if (activeFinish) {
      const finish = activeFinish;
      activeFinish = null;
      finish(outcome || "interrupted");
    }
    if (activeAbort) {
      try {
        activeAbort.abort();
      } catch (_err) { /* already aborted */ }
      activeAbort = null;
    }
    activePriority = 0;
    activeRadioEventId = null;
  }

  function dropQueuedBelow(priority) {
    const keep = [];
    for (const job of busQueue) {
      if (job.priority < priority) job.resolve(false);
      else keep.push(job);
    }
    busQueue = keep;
  }

  function compareJobs(a, b) {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.seq - b.seq;
  }

  function enqueueBus(job) {
    if (job.priority >= PRIORITY_CRITICAL && (activePlayer || activeAbort || activePriority > 0)) {
      if (activePriority < job.priority) stopActivePlayback("interrupted");
    }
    if (job.priority >= PRIORITY_CRITICAL) dropQueuedBelow(job.priority);
    job.seq = busSeq++;
    busQueue.push(job);
    busQueue.sort(compareJobs);
    busPump = busPump.then(runBus).catch(() => runBus());
    return job.promise;
  }

  async function runBus() {
    while (busQueue.length) {
      const job = busQueue.shift();
      activePriority = job.priority;
      activeAbort = new AbortController();
      const signal = activeAbort.signal;
      let result = false;
      try {
        result = await job.play(signal);
      } catch (err) {
        if (err && err.name === "AbortError") result = false;
        else result = false;
      } finally {
        if (activeAbort) activeAbort = null;
        if (activeOwnerWatch) {
          clearInterval(activeOwnerWatch);
          activeOwnerWatch = null;
        }
        activePlayer = null;
        activeFinish = null;
        activePriority = 0;
      }
      job.resolve(result);
    }
  }

  function bindActivePlayer(player, finish) {
    activePlayer = player;
    activeFinish = finish;
  }

  let gestureArmed = false;
  function armOnGesture() {
    if (gestureArmed) return;
    gestureArmed = true;
    const go = () => {
      gestureArmed = false;
      document.removeEventListener("pointerdown", go, true);
      document.removeEventListener("keydown", go, true);
      setStatus("Radio on. Engineer calls play through team radio.");
      Array.from(pending.values()).forEach((m) => speakIfRadio(m));
    };
    document.addEventListener("pointerdown", go, true);
    document.addEventListener("keydown", go, true);
  }

  const MIC_LABELS = {
    closed: "Wheel radio — talkback idle",
    recording: "Wheel radio — you are transmitting",
    processing: "Wheel radio — processing",
    responding: "Wheel radio — engineer replying",
  };

  function formatMicState(state) {
    const key = String(state || "closed").toLowerCase();
    return MIC_LABELS[key] || `Wheel radio — ${key}`;
  }

  async function refreshLiveTalkback() {
    if (!pttButton) return;
    try {
      const res = await fetch(`${API}/api/race-engineer/live-status`);
      if (!res.ok) return;
      const data = await res.json();
      const mic = data && data.mic_state;
      pttButton.textContent = formatMicState(mic);
      pttButton.setAttribute("aria-label", formatMicState(mic));
      if (mic === "recording") pttButton.classList.add("ptt-live");
      else pttButton.classList.remove("ptt-live");
    } catch (_err) { /* backend offline */ }
  }

  async function submitTalk(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) throw new Error("empty");
    const res = await fetch(`${API}/api/race-engineer/talk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: trimmed }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    setStatus("Question sent. The reply plays on team radio when it arrives.");
    return data;
  }

  function bindPtt(button, opts) {
    if (!button) return;
    pttButton = button;
    pttGetText = opts && typeof opts.getText === "function" ? opts.getText : null;
    button.title = "Desktop talkback uses Right Ctrl or the wheel. Hold here to send a typed question.";
    void refreshLiveTalkback();
    if (liveStatusTimer) clearInterval(liveStatusTimer);
    liveStatusTimer = setInterval(refreshLiveTalkback, 2000);

    const onDown = (event) => {
      event.preventDefault();
      pttHolding = true;
      button.classList.add("ptt-hold");
    };
    const onUp = async (event) => {
      event.preventDefault();
      if (!pttHolding) return;
      pttHolding = false;
      button.classList.remove("ptt-hold");
      const typed = pttGetText ? pttGetText() : "";
      if (!typed) {
        setStatus("Hold Wheel radio while desktop talkback is live, or type a question and hold to send.");
        return;
      }
      try {
        await submitTalk(typed);
        if (opts && typeof opts.clearText === "function") opts.clearText();
      } catch (_err) {
        setStatus("Could not send the question.");
      }
    };
    button.addEventListener("pointerdown", onDown);
    button.addEventListener("pointerup", onUp);
    button.addEventListener("pointerleave", onUp);
    button.addEventListener("pointercancel", onUp);
  }

  async function askText(text) {
    return submitTalk(text);
  }

  function speakIfRadio(message) {
    if (!message) return Promise.resolve(false);
    const inflightKey = message.event_id ? String(message.event_id) : dedupeId(message);
    if (inflightKey && playbackInFlight.has(inflightKey)) return Promise.resolve(false);
    if (inflightKey) playbackInFlight.add(inflightKey);
    const job = speakIfRadioAttempt(message, 0).finally(() => {
      if (inflightKey) {
        playbackInFlight.delete(inflightKey);
        inflightPlayback.delete(inflightKey);
      }
    });
    if (inflightKey) inflightPlayback.set(inflightKey, job);
    return job;
  }

  async function speakIfRadioAttempt(message, attempt) {
    if (!message || message.speak === false) return false;
    if (feedPlaybackBlocked(message)) {
      rememberFeedPermanent(message);
      return false;
    }
    if (!isPlayableKind(message)) return false;
    if (shouldDropTalkbackAck(message)) return false;

    const id = dedupeId(message);
    if (!id || playbackCommitted(message)) return false;
    if (message.event_id && claimDeniedSession.has(String(message.event_id))) return false;

    if (!hasValidEmittedUtc(message) || ageSeconds(message) > MAX_CALL_AGE_S) {
      rememberFeedPermanent(message);
      reportPlayback(message, "skipped");
      return false;
    }

    if (!userHasClicked()) {
      setStatus("Click anywhere on the page to hear the engineer.");
      pending.set(id, message);
      armOnGesture();
      return false;
    }
    pending.delete(id);

    const priority = resolvePriority(message);
    if (priority >= PRIORITY_CRITICAL) {
      abortDynamicSpeakPrefetches();
      if (activePriority > 0 && activePriority < priority) stopActivePlayback("interrupted");
      dropQueuedBelow(priority);
    }

    let ticket;
    try {
      ticket = await claimEvent(message);
    } catch (_err) {
      ticket = { granted: false };
    }
    if (!ticket || ticket.granted !== true) {
      if (mayRetryPlayback(message, attempt)) {
        await waitPlaybackBackoff(attempt);
        return speakIfRadioAttempt(message, attempt + 1);
      }
      if (message.event_id) claimDeniedSession.add(String(message.event_id));
      const denyReason = ticket && ticket.reason ? String(ticket.reason) : "";
      if (denyReason !== "duplicate_event") reportPlayback(message, "skipped");
      return false;
    }

    const check = await revalidate(message);
    if (!check || check.play === false) {
      reportPlayback(message, "skipped");
      return false;
    }

    const clips = Array.isArray(message.clips) ? message.clips : [];
    const play = clips.length
      ? playRecorded(clips, message, priority)
      : (message.dynamic ? playDynamic(message, priority) : Promise.resolve(speakLocal(message.text)));
    const ok = await play;

    if (ok !== true && ok !== "played" && ok !== false) {
      reportPlayback(message, "failed");
      if (ok !== "denied") setStatus("Engineer audio failed. The line is in Team Radio.");
    }

    return ok;
  }

  function reportPlayback(message, playback) {
    if (!message || !message.event_id) return;
    fetch(`${API}/api/radio/playback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: message.event_id, playback: playback, renderer: "browser" }),
    }).catch(() => {});
  }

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
    })
      .then((res) => {
        if (!res || !res.ok) return { granted: false };
        return res.json();
      })
      .then((data) => {
        if (data && data.granted === true) return data;
        return {
          granted: false,
          reason: data && data.reason ? String(data.reason) : "",
        };
      })
      .catch(() => ({ granted: false, reason: "" }));
  }

  function revalidate(message) {
    const critical = resolvePriority(message) >= PRIORITY_CRITICAL;
    const failClosed = () => (critical ? { play: true } : { play: false });
    if (!message || !message.event_id) return Promise.resolve(failClosed());
    return fetch(`${API}/api/radio/revalidate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: message.event_id }),
    })
      .then((res) => {
        if (!res.ok) return failClosed();
        return res.json().then((data) => data || failClosed()).catch(() => failClosed());
      })
      .catch(() => failClosed());
  }

  function releaseSpeaker(claim) {
    if (!claim || !claim.generation) return Promise.resolve();
    return fetch(`${API}/api/radio/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner: "browser", generation: claim.generation }),
    })
      .then(() => {})
      .catch(() => {});
  }

  function rememberRelease(claim) {
    let pendingRelease = null;
    return () => {
      if (!pendingRelease) pendingRelease = releaseSpeaker(claim);
      return pendingRelease;
    };
  }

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

  async function claimSpeaker(priority, seconds) {
    try {
      const res = await fetch(`${API}/api/radio/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner: "browser", priority: priority, seconds: seconds }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data && data.granted ? data : null;
    } catch (_err) {
      return null;
    }
  }

  function watchOwner(claim, player, playback) {
    if (!claim || !claim.generation) return;
    activeOwnerWatch = setInterval(async () => {
      try {
        const owner = await fetch(`${API}/api/radio/owner`);
        const data = owner.ok ? await owner.json() : {};
        if (data.generation && data.generation !== claim.generation) {
          clearInterval(activeOwnerWatch);
          activeOwnerWatch = null;
          try {
            player.pause();
          } catch (_err) { /* already stopped */ }
          playback.finish("interrupted");
        }
      } catch (_err) { /* keep playing until the clip ends */ }
    }, 200);
  }

  async function prefetchDynamicSpeak(message, priority) {
    const eventId = message && message.event_id ? String(message.event_id) : "";
    const abort = new AbortController();
    if (eventId) dynamicSpeakPrefetch.set(eventId, abort);
    let speakTry = 0;
    try {
      while (speakTry <= PLAYBACK_RETRY_MAX) {
        let res;
        try {
          res = await fetch(`${API}/api/radio/speak`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: message.text || "",
              event_id: message.event_id,
              kind: message.kind,
              priority: priority,
            }),
            signal: abort.signal,
          });
        } catch (err) {
          if (err && err.name === "AbortError") return { ok: false, outcome: false };
          if (speakTry < PLAYBACK_RETRY_MAX) {
            speakTry += 1;
            await waitPlaybackBackoff(speakTry - 1);
            continue;
          }
          return { ok: false, outcome: "failed" };
        }
        if (!res.ok) {
          if (res.status === 503 && speakTry < PLAYBACK_RETRY_MAX) {
            speakTry += 1;
            await waitPlaybackBackoff(speakTry - 1);
            continue;
          }
          rememberSpeakTerminalDeny(message, res.status);
          return { ok: false, outcome: "failed" };
        }
        const url = URL.createObjectURL(await res.blob());
        return {
          ok: true,
          url: url,
          dispose: () => {
            try {
              URL.revokeObjectURL(url);
            } catch (_err) { /* already revoked */ }
          },
        };
      }
      return { ok: false, outcome: "failed" };
    } finally {
      if (eventId) dynamicSpeakPrefetch.delete(eventId);
    }
  }

  function playDynamic(message, priority) {
    return prefetchDynamicSpeak(message, priority).then((prepared) => {
      if (!prepared || !prepared.ok) {
        return prepared && prepared.outcome !== undefined && prepared.outcome !== null
          ? prepared.outcome
          : "failed";
      }

      let resolveJob;
      const promise = new Promise((resolve) => {
        resolveJob = resolve;
      });
      const job = {
        priority: priority || PRIORITY_COMMENTARY,
        promise: promise,
        resolve: resolveJob,
        play: async (signal) => {
          const check = await revalidate(message);
          if (!check || check.play === false) {
            prepared.dispose();
            reportPlayback(message, "skipped");
            return false;
          }
          if (signal.aborted) {
            prepared.dispose();
            return false;
          }
          const claim = await claimSpeaker(priority || PRIORITY_COMMENTARY, 20);
          if (!claim) {
            prepared.dispose();
            return "denied";
          }
          const release = rememberRelease(claim);
          const radioEventId = message && message.event_id ? String(message.event_id) : "";
          try {
            const player = new Audio(prepared.url);
            player._radioEventId = message && message.event_id;
            markPlaybackStarted(message);
            reportPlayback(message, "playing");
            const playback = playAudio(player);
            bindActivePlayer(player, playback.finish);
            watchOwner(claim, player, playback);
            const finished = await playback.done;
            if (signal.aborted || finished === "interrupted") return false;
            reportPlayback(message, finished === "played" ? "played" : "failed");
            return finished === "played";
          } finally {
            if (activeRadioEventId === radioEventId) activeRadioEventId = null;
            if (activeOwnerWatch) {
              clearInterval(activeOwnerWatch);
              activeOwnerWatch = null;
            }
            prepared.dispose();
            await release();
          }
        },
      };
      return enqueueBus(job);
    });
  }

  function playRecorded(clips, message, priority) {
    let resolveJob;
    const promise = new Promise((resolve) => {
      resolveJob = resolve;
    });
    const job = {
      priority: priority || PRIORITY_COMMENTARY,
      promise: promise,
      resolve: resolveJob,
      play: async (signal) => {
        const claim = await claimSpeaker(priority || PRIORITY_COMMENTARY, 30);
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
        let url = "";
        const release = rememberRelease(claim);
        const radioEventId = message && message.event_id ? String(message.event_id) : "";
        try {
          const res = await fetch(`${API}/api/radio/render`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ plan: clips }),
            signal: signal,
          });
          if (signal.aborted) return false;
          if (!res.ok) return false;
          url = URL.createObjectURL(await res.blob());
          const player = new Audio(url);
          player._radioEventId = message && message.event_id;
          markPlaybackStarted(message);
          if (message && message.event_id) {
            fetch(`${API}/api/radio/playback`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ event_id: message.event_id, playback: "playing" }),
            }).catch(() => {});
          }
          const playback = playAudio(player);
          bindActivePlayer(player, playback.finish);
          watchOwner(claim, player, playback);
          const finished = await playback.done;
          if (signal.aborted || finished === "interrupted") return false;
          if (message && message.event_id) {
            fetch(`${API}/api/radio/playback`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ event_id: message.event_id, playback: finished }),
            }).catch(() => {});
          }
          return finished === "played";
        } catch (err) {
          if (err && err.name === "AbortError") return false;
          return false;
        } finally {
          if (activeRadioEventId === radioEventId) activeRadioEventId = null;
          if (activeOwnerWatch) {
            clearInterval(activeOwnerWatch);
            activeOwnerWatch = null;
          }
          if (url) {
            try {
              URL.revokeObjectURL(url);
            } catch (_err) { /* already revoked */ }
          }
          await release();
        }
      },
    };
    return enqueueBus(job);
  }

  window.RaceRadio = {
    bindPtt: bindPtt,
    askText: askText,
    submitTalk: submitTalk,
    speakIfRadio: speakIfRadio,
    setStatusHandler: (fn) => {
      statusFn = fn;
      if (lastStatus) fn(lastStatus);
    },
    setCardHandler: (fn) => {
      cardFn = fn;
    },
  };

  armOnGesture();
  setStatus("Radio off: click anywhere on the page to hear the engineer.");
})();