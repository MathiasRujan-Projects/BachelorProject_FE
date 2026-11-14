// Browser radio claim, release, and voice guards.
// Run with: node --test race-radio.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";

const source = readFileSync(new URL("./race-radio.js", import.meta.url), "utf8");

function freshState(overrides) {
  return Object.assign({
    eventClaim: "grant",
    render: "ok",
    speak: "ok",
    claim: "grant",
    audioMode: "end",
    revalidate: "play",
    osSpeaks: 0,
    audios: 0,
    ownerGeneration: null,
    holdingAudio: null,
    rtcConstructs: 0,
    audioPlayOrder: [],
    pendingAudioEventId: null,
  }, overrides);
}

function line(id, extra) {
  return Object.assign({
    speak: true,
    kind: "lap_radio",
    event_id: id,
    emitted_utc: new Date().toISOString(),
    text: "Box this lap. Box, box.",
    action: "BOX",
    clips: [{ message: "PIT_002" }],
  }, extra);
}

function releaseHeld(state) {
  if (state.holdingAudio && typeof state.holdingAudio.onended === "function") {
    state.holdingAudio.onended();
    state.holdingAudio = null;
  }
}

function endpoint(url) {
  return String(url).split("/").pop();
}

function memoryStorage() {
  const bag = {};
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(bag, key) ? bag[key] : null;
    },
    setItem(key, value) {
      bag[key] = String(value);
    },
    bag,
  };
}

function loadRadio(state, opts) {
  const calls = [];
  const logs = [];
  let generation = 0;
  const storage = (opts && opts.storage) || memoryStorage();
  const speech = {
    speak() {
      state.osSpeaks += 1;
    },
  };

  class FakeAudio {
    constructor() {
      state.audios += 1;
      if (state.audioMode === "throw") throw new Error("audio element failed");
      this.listeners = {};
    }

    addEventListener(type, fn) {
      this.listeners[type] = fn;
    }

    pause() {}

    play() {
      const mode = state.audioMode;
      if (mode === "play-reject") return Promise.reject(new Error("play failed"));
      if (mode === "hold") {
        state.holdingAudio = this;
        return Promise.resolve();
      }
      if (this._radioEventId) {
        state.audioPlayOrder.push(String(this._radioEventId));
      } else if (state.pendingAudioEventId) {
        state.audioPlayOrder.push(state.pendingAudioEventId);
        state.pendingAudioEventId = null;
      }
      queueMicrotask(() => {
        if (mode === "error") {
          if (typeof this.onerror === "function") this.onerror(new Error("media"));
          return;
        }
        if (mode === "abort") {
          if (typeof this.onabort === "function") this.onabort();
          if (typeof this.listeners.abort === "function") this.listeners.abort();
          return;
        }
        if (typeof this.onended === "function") this.onended();
      });
      return Promise.resolve();
    }
  }

  async function fetchImpl(url, opts) {
    const path = String(url);
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    const entry = { url: path, method: (opts && opts.method) || "GET", body };
    calls.push(entry);
    const name = endpoint(path);
    if (name === "event") {
      if (state.eventClaim === "throw") throw new Error("network");
      if (state.eventClaim === "http") return { ok: false, status: 503 };
      if (state.eventClaim === "bad-json") {
        return { ok: true, status: 200, json: async () => { throw new Error("bad json"); } };
      }
      if (state.eventClaim === "deny") {
        return { ok: true, status: 200, json: async () => ({ granted: false, reason: "duplicate_event" }) };
      }
      if (state.eventClaim === "deny-once") {
        state.eventTries = (state.eventTries || 0) + 1;
        if (state.eventTries < 2) {
          return { ok: true, status: 200, json: async () => ({ granted: false, reason: "duplicate_event" }) };
        }
      }
      if (state.eventClaim === "duplicate-second") {
        state.eventTries = (state.eventTries || 0) + 1;
        if (state.eventTries > 1) {
          return { ok: true, status: 200, json: async () => ({ granted: false, reason: "duplicate_event" }) };
        }
      }
      return { ok: true, status: 200, json: async () => ({ granted: true, event_id: body && body.event_id }) };
    }
    if (name === "revalidate") {
      if (state.revalidate === "deny") return { ok: true, json: async () => ({ play: false }) };
      if (state.revalidate === "deny-before-play") {
        state.revalidateTries = (state.revalidateTries || 0) + 1;
        if (state.revalidateTries >= 2) {
          return { ok: true, json: async () => ({ play: false }) };
        }
      }
      if (state.revalidate === "http") return { ok: false, status: 503 };
      return { ok: true, json: async () => ({ play: true }) };
    }
    if (name === "claim") {
      if (state.claim === "404") return { ok: false, status: 404 };
      generation += 1;
      const gen = "gen-" + generation;
      state.ownerGeneration = gen;
      entry.generation = gen;
      return { ok: true, json: async () => ({ granted: true, generation: gen }) };
    }
    if (name === "render") {
      if (state.render === "throw") throw new Error("render failed");
      if (state.render === "http") return { ok: false, status: 404 };
      if (state.nextRenderEventId) {
        state.pendingAudioEventId = state.nextRenderEventId;
        state.nextRenderEventId = null;
      }
      return { ok: true, status: 200, blob: async () => ({ byteLength: 8 }) };
    }
    if (name === "speak") {
      if (body && body.event_id) state.pendingAudioEventId = body.event_id;
      if (state.speak === "throw") throw new Error("speak failed");
      if (state.speak === "409") return { ok: false, status: 409 };
      if (state.speak === "http") return { ok: false, status: 409 };
      if (state.speak === "503-then-ok") {
        state.speakTries = (state.speakTries || 0) + 1;
        if (state.speakTries < 2) return { ok: false, status: 503 };
      }
      if (state.speak === "slow") {
        await new Promise((resolve, reject) => {
          const delay = state.speakDelayMs || 40;
          const timer = setTimeout(resolve, delay);
          if (opts && opts.signal) {
            if (opts.signal.aborted) {
              clearTimeout(timer);
              reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
              return;
            }
            opts.signal.addEventListener("abort", () => {
              clearTimeout(timer);
              reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            }, { once: true });
          }
        });
      }
      return { ok: true, status: 200, blob: async () => ({ byteLength: 8 }) };
    }
    if (name === "release" || name === "playback") return { ok: true, json: async () => ({ ok: true }) };
    if (name === "owner") {
      return { ok: true, json: async () => ({ owner: "browser", generation: state.ownerGeneration }) };
    }
    if (path.includes("live-status")) {
      return { ok: true, json: async () => ({ mic_state: "closed" }) };
    }
    if (path.includes("talk")) {
      return { ok: true, json: async () => ({ ok: true }) };
    }
    return { ok: false, status: 404 };
  }

  class FakeRTC {
    constructor() {
      state.rtcConstructs += 1;
    }
  }

  const windowObj = { speechSynthesis: speech, sessionStorage: storage };
  const sandbox = {
    window: windowObj,
    sessionStorage: storage,
    console: { log: (...args) => logs.push(args) },
    document: {
      addEventListener() {},
      removeEventListener() {},
      createElement() { return {}; },
    },
    navigator: { userActivation: { hasBeenActive: true } },
    fetch: fetchImpl,
    RTCPeerConnection: FakeRTC,
    Audio: FakeAudio,
    URL: {
      createObjectURL() { return "blob:radio-test"; },
      revokeObjectURL() {},
    },
    speechSynthesis: speech,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    AbortController: globalThis.AbortController,
  };
  createContext(sandbox);
  runInContext(source, sandbox, { filename: "race-radio.js" });
  return { radio: windowObj.RaceRadio, calls, state, storage, logs };
}

function names(calls) {
  return calls.map((call) => endpoint(call.url));
}

function count(calls, name) {
  return calls.filter((call) => endpoint(call.url) === name).length;
}

function assertNotPlayed(result) {
  assert.notEqual(result, true);
  assert.notEqual(result, "played");
}

test("a failed event response does not play", async () => {
  const { radio, calls, state } = loadRadio(freshState({ eventClaim: "http" }));
  const result = await radio.speakIfRadio(line("evt-http"));
  assert.equal(result, false);
  assert.equal(count(calls, "event"), 3);
  assert.equal(count(calls, "render"), 0);
  assert.equal(count(calls, "claim"), 0);
  assert.equal(count(calls, "speak"), 0);
  assert.equal(state.audios, 0);
  assert.equal(state.osSpeaks, 0);
  const playback = calls.filter((call) => endpoint(call.url) === "playback");
  assert.equal(playback.length, 1);
  assert.equal(playback[0].body.playback, "skipped");
});

test("a network error on the event claim does not play", async () => {
  const { radio, calls, state } = loadRadio(freshState({ eventClaim: "throw" }));
  assert.equal(await radio.speakIfRadio(line("evt-offline")), false);
  assert.equal(count(calls, "event"), 3);
  assert.equal(count(calls, "render"), 0);
  assert.equal(count(calls, "claim"), 0);
  assert.equal(state.audios, 0);
  assert.equal(state.osSpeaks, 0);
});

test("an unreadable event response does not play", async () => {
  const { radio, calls, state } = loadRadio(freshState({ eventClaim: "bad-json" }));
  assert.equal(await radio.speakIfRadio(line("evt-bad")), false);
  assert.equal(count(calls, "render"), 0);
  assert.equal(count(calls, "claim"), 0);
  assert.equal(state.audios, 0);
});

test("a denied event claim does not play", async () => {
  const { radio, calls, state } = loadRadio(freshState({ eventClaim: "deny" }));
  assert.equal(await radio.speakIfRadio(line("evt-deny")), false);
  assert.equal(count(calls, "event"), 3);
  assert.equal(count(calls, "render"), 0);
  assert.equal(count(calls, "claim"), 0);
  assert.equal(state.osSpeaks, 0);
});

test("a granted event plays once and releases the speakers", async () => {
  const { radio, calls, state } = loadRadio(freshState());
  assert.equal(await radio.speakIfRadio(line("evt-ok")), true);
  assert.equal(count(calls, "render"), 1);
  assert.equal(count(calls, "claim"), 1);
  const release = calls.filter((call) => endpoint(call.url) === "release");
  assert.equal(release.length, 1);
  assert.deepEqual(release[0].body, { owner: "browser", generation: "gen-1" });
  assert.equal(state.osSpeaks, 0);
  const played = calls.filter((call) => endpoint(call.url) === "playback" && call.body.playback === "played");
  assert.equal(played.length, 1);
  assert.equal(played[0].body.event_id, "evt-ok");
});

test("a failed render releases the speakers and the next line still plays", { timeout: 3000 }, async () => {
  const state = freshState({ render: "http" });
  const { radio, calls } = loadRadio(state);
  assert.equal(await radio.speakIfRadio(line("evt-render-fail")), false);
  const release = calls.filter((call) => endpoint(call.url) === "release");
  assert.equal(release.length, 1);
  assert.deepEqual(release[0].body, { owner: "browser", generation: "gen-1" });
  assert.equal(state.audios, 0);
  state.render = "ok";
  assert.equal(await radio.speakIfRadio(line("evt-render-next")), true);
  const order = names(calls);
  const firstRelease = order.indexOf("release");
  const claims = order.map((name, index) => (name === "claim" ? index : -1)).filter((index) => index >= 0);
  assert.equal(claims.length, 2);
  assert.ok(firstRelease !== -1 && firstRelease < claims[1]);
  assert.equal(count(calls, "render"), 2);
  assert.equal(state.osSpeaks, 0);
});

test("a render network error releases the speakers", async () => {
  const { radio, calls, state } = loadRadio(freshState({ render: "throw" }));
  assert.equal(await radio.speakIfRadio(line("evt-render-throw")), false);
  const release = calls.filter((call) => endpoint(call.url) === "release");
  assert.equal(release.length, 1);
  assert.equal(release[0].body.generation, "gen-1");
  assert.equal(state.audios, 0);
  assert.equal(state.osSpeaks, 0);
});

async function recoversAfter(mode) {
  const state = freshState({ audioMode: mode });
  const { radio, calls } = loadRadio(state);
  assert.equal(await radio.speakIfRadio(line("evt-bad-audio")), false);
  const release = calls.filter((call) => endpoint(call.url) === "release");
  assert.equal(release.length, 1);
  assert.equal(release[0].body.owner, "browser");
  assert.equal(release[0].body.generation, "gen-1");
  state.audioMode = "end";
  assert.equal(await radio.speakIfRadio(line("evt-after-" + mode)), true);
  assert.equal(count(calls, "render"), 2);
  assert.equal(count(calls, "release"), 2);
  const played = calls.filter((call) => endpoint(call.url) === "playback" && call.body.playback === "played");
  assert.equal(played.length, 1);
  assert.equal(played[0].body.event_id, "evt-after-" + mode);
  assert.equal(state.osSpeaks, 0);
}

test("an audio element error releases and later playback still runs", { timeout: 3000 }, async () => {
  await recoversAfter("error");
});

test("an audio abort releases and later playback still runs", { timeout: 3000 }, async () => {
  await recoversAfter("abort");
});

test("a rejected audio play releases and later playback still runs", { timeout: 3000 }, async () => {
  await recoversAfter("play-reject");
});

test("an audio constructor failure releases and later playback still runs", { timeout: 3000 }, async () => {
  await recoversAfter("throw");
});

test("the same event id is never played twice", { timeout: 3000 }, async () => {
  const { radio, calls } = loadRadio(freshState());
  const message = line("evt-same");
  const first = radio.speakIfRadio(message);
  const second = radio.speakIfRadio(message);
  assert.equal(await second, false);
  assert.equal(await first, true);
  assert.equal(await radio.speakIfRadio(message), false);
  assert.equal(count(calls, "event"), 1);
  assert.equal(count(calls, "render"), 1);
  assert.equal(count(calls, "claim"), 1);
});

test("automatic lap, damage, and track lines never use the OS voice", { timeout: 3000 }, async () => {
  const state = freshState();
  const { radio, calls } = loadRadio(state);
  for (const kind of ["lap_radio", "damage", "track"]) {
    assert.equal(await radio.speakIfRadio(line(kind + "-clip", { kind })), true);
    assert.equal(await radio.speakIfRadio(line(kind + "-missing", {
      kind,
      clips: [],
      dynamic: false,
      text: "No clip for " + kind,
    })), false);
  }
  state.render = "http";
  assertNotPlayed(await radio.speakIfRadio(line("damage-fail", { kind: "damage" })));
  state.render = "ok";
  state.speak = "http";
  assertNotPlayed(await radio.speakIfRadio(line("track-dynamic", {
    kind: "track",
    clips: [],
    dynamic: true,
    text: "Safety car deployed",
  })));
  assert.equal(state.osSpeaks, 0);
  assert.equal(calls.some((call) => /speech|synthesis/i.test(call.url)), false);
});

test("a failed dynamic line releases the speakers and the next recorded line plays", { timeout: 3000 }, async () => {
  const state = freshState({ speak: "http" });
  const { radio, calls } = loadRadio(state);
  assertNotPlayed(await radio.speakIfRadio(line("dyn-fail", { clips: [], dynamic: true, text: "Gap two seconds" })));
  const release = calls.filter((call) => endpoint(call.url) === "release");
  assert.equal(release.length, 0);
  assert.equal(count(calls, "speak"), 1);
  assert.equal(state.audios, 0);
  state.speak = "ok";
  assert.equal(await radio.speakIfRadio(line("after-dyn")), true);
  assert.equal(count(calls, "claim"), 1);
  assert.equal(count(calls, "release"), 1);
  assert.equal(state.osSpeaks, 0);
});

test("a speak network error releases the speakers", async () => {
  const { radio, calls, state } = loadRadio(freshState({ speak: "throw" }));
  assertNotPlayed(await radio.speakIfRadio(line("dyn-throw", { clips: [], dynamic: true, text: "Pace" })));
  assert.equal(count(calls, "event"), 1);
  assert.equal(count(calls, "speak"), 3);
  assert.equal(count(calls, "release"), 0);
  assert.equal(state.osSpeaks, 0);
  assert.equal(state.audios, 0);
});

test("questions and silent rows are not automatic radio", async () => {
  const { radio, calls, state } = loadRadio(freshState());
  assert.equal(await radio.speakIfRadio({ speak: true, kind: "question", event_id: "q1", text: "Which tyre?" }), false);
  assert.equal(await radio.speakIfRadio({ speak: false, kind: "lap_radio", event_id: "quiet", text: "Box" }), false);
  assert.equal(calls.length, 0);
  assert.equal(state.osSpeaks, 0);
  assert.equal(state.audios, 0);
});

function functionBody(name) {
  const match = new RegExp("function\\s+" + name + "\\s*\\(").exec(source);
  assert.ok(match, name + " is missing");
  const open = source.indexOf("{", match.index);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error("unclosed " + name);
}

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

test("the OS voice guard stays on the automatic path", () => {
  assert.match(
    source,
    /Automatic lap, damage, track, and talkback lines never use speechSynthesis\./,
  );
  const local = stripComments(functionBody("speakLocal")).replace(/\s+/g, " ").trim();
  assert.equal(local, "return false;");
  const automatic = ["speakIfRadioAttempt", "playRecorded", "playDynamic", "speakLocal"]
    .map((name) => stripComments(functionBody(name)))
    .join("\n");
  assert.equal(automatic.includes("speechSynthesis"), false);
  assert.equal(automatic.includes("RTCPeerConnection"), false);
  assert.equal(functionBody("speakIfRadioAttempt").includes("speakLocal"), true);
});

test("speaker claim 404 does not play", async () => {
  const { radio, calls, state } = loadRadio(freshState({ claim: "404" }));
  assertNotPlayed(await radio.speakIfRadio(line("evt-claim-404")));
  assert.equal(count(calls, "claim"), 1);
  assert.equal(count(calls, "render"), 0);
  assert.equal(state.audios, 0);
});

test("rows without a valid timestamp are not spoken", async () => {
  const { radio, calls, state } = loadRadio(freshState());
  const stale = line("evt-stale", { emitted_utc: "not-a-date" });
  assert.equal(await radio.speakIfRadio(stale), false);
  assert.equal(count(calls, "event"), 0);
  assert.equal(state.audios, 0);
  const missing = line("evt-missing-ts");
  delete missing.emitted_utc;
  assert.equal(await radio.speakIfRadio(missing), false);
  assert.equal(count(calls, "event"), 0);
});

test("critical preempts talkback mid-play and plays once", { timeout: 3000 }, async () => {
  const state = freshState({ audioMode: "hold" });
  const { radio, calls } = loadRadio(state);
  const talkback = line("tb-preempt", {
    kind: "talkback",
    clips: [{ message: "TALK_001" }],
    text: "Stay out one more lap.",
    action: "",
    importance: 0,
  });
  const slow = radio.speakIfRadio(talkback);
  for (let i = 0; i < 80 && state.audios < 1; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(state.audios, 1);
  const critical = line("crit-preempt", { event_id: "crit-preempt", action: "BOX" });
  const fast = radio.speakIfRadio(critical);
  state.audioMode = "end";
  releaseHeld(state);
  assert.equal(await fast, true);
  assert.equal(await slow, false);
  assert.equal(count(calls, "speak"), 0);
  assert.equal(count(calls, "render"), 2);
  assert.equal(await radio.speakIfRadio(talkback), false);
  assert.equal(count(calls, "render"), 2);
  assert.equal(count(calls, "event"), 2);
});

test("duplicate event_id in the feed is dropped", { timeout: 3000 }, async () => {
  const { radio, calls } = loadRadio(freshState());
  const message = line("evt-dedupe");
  assert.equal(await radio.speakIfRadio(message), true);
  assert.equal(await radio.speakIfRadio(message), false);
  assert.equal(count(calls, "event"), 1);
});

test("live radio does not create WebRTC", () => {
  const state = freshState();
  loadRadio(state);
  assert.equal(state.rtcConstructs, 0);
  assert.equal(source.includes("RTCPeerConnection"), false);
});

test("feed playback interrupted is not queued and survives reload", async () => {
  const storage = memoryStorage();
  const row = line("evt-interrupted", {
    kind: "talkback",
    dynamic: true,
    clips: [],
    playback: "interrupted",
    text: "Already cut.",
  });
  const first = loadRadio(freshState(), { storage });
  assert.equal(await first.radio.speakIfRadio(row), false);
  assert.equal(first.state.audios, 0);
  assert.equal(count(first.calls, "event"), 0);
  const second = loadRadio(freshState(), { storage });
  assert.equal(await second.radio.speakIfRadio(row), false);
  assert.equal(count(second.calls, "event"), 0);
  assert.equal(second.state.audios, 0);
  const stored = JSON.parse(storage.getItem("raceRadioSpokenEventIds") || "[]");
  assert.deepEqual(stored, ["evt-interrupted"]);
});

test("unknown kind with priority at least 30 is playable", async () => {
  const { radio, calls, logs, state } = loadRadio(freshState());
  const row = line("evt-unknown-kind", {
    kind: "safety_alert",
    importance: 3,
    action: "",
    clips: [{ message: "SAFETY_001" }],
  });
  assert.equal(await radio.speakIfRadio(row), true);
  assert.equal(count(calls, "render"), 1);
  assert.ok(logs.some((entry) => String(entry[0]).includes("urgent unknown kind")));
  assert.equal(state.audios, 1);
});

function talkbackAnswer(eventId, extra) {
  return line(eventId, Object.assign({
    kind: "talkback",
    dynamic: true,
    clips: [],
    action: "",
    importance: 0,
    text: "Copy that.",
  }, extra));
}

function talkbackAck(eventId, answerEventId, extra) {
  return line(eventId, Object.assign({
    kind: "talkback_ack",
    action: "",
    importance: 0,
    clips: [{ message: "PHASE9_ACK_001" }],
    context: { answer_event_id: answerEventId },
  }, extra));
}

test("talkback ack plays before its answer", { timeout: 3000 }, async () => {
  const { radio, calls, state } = loadRadio(freshState());
  const answerId = "ans-order";
  const pAck = radio.speakIfRadio(talkbackAck("ack-order", answerId));
  const pAnswer = radio.speakIfRadio(talkbackAnswer(answerId));
  assert.equal(await pAck, true);
  assert.equal(await pAnswer, true);
  assert.equal(state.audios, 2);
  assert.equal(count(calls, "render"), 1);
  assert.equal(count(calls, "speak"), 1);
});

test("talkback ack is skipped when the answer audio has started", { timeout: 3000 }, async () => {
  const { radio, calls, state } = loadRadio(freshState());
  const answerId = "ans-first";
  assert.equal(await radio.speakIfRadio(talkbackAnswer(answerId)), true);
  assert.equal(await radio.speakIfRadio(talkbackAck("ack-late", answerId)), false);
  assert.equal(count(calls, "render"), 0);
  assert.equal(count(calls, "speak"), 1);
  assert.equal(state.audios, 1);
  const events = calls.filter((call) => endpoint(call.url) === "event").map((call) => call.body.event_id);
  assert.equal(events.includes("ack-late"), false);
});

test("talkback ack plays while answer TTS is still pending", { timeout: 5000 }, async () => {
  const state = freshState({ speak: "slow", speakDelayMs: 120 });
  const { radio, calls } = loadRadio(state);
  const answerId = "ans-pending";
  const answerPromise = radio.speakIfRadio(talkbackAnswer(answerId));
  for (let i = 0; i < 40 && count(calls, "event") < 1; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(count(calls, "event"), 1);
  assert.equal(await radio.speakIfRadio(talkbackAck("ack-pending", answerId)), true);
  assert.equal(await answerPromise, true);
  assert.equal(count(calls, "render"), 1);
  assert.equal(count(calls, "speak"), 1);
  assert.equal(state.audios, 2);
});

test("a denied event claim is retried and plays on the next grant", { timeout: 5000 }, async () => {
  const storage = memoryStorage();
  const state = freshState({ eventClaim: "deny-once" });
  const { radio, calls } = loadRadio(state, { storage });
  const row = line("evt-retry-grant");
  const result = radio.speakIfRadio(row);
  assert.equal(storage.getItem("raceRadioSpokenEventIds"), null);
  assert.equal(await result, true);
  assert.equal(state.eventTries, 2);
  assert.equal(count(calls, "event"), 2);
  assert.equal(count(calls, "render"), 1);
  const stored = JSON.parse(storage.getItem("raceRadioSpokenEventIds") || "[]");
  assert.deepEqual(stored, ["evt-retry-grant"]);
});

test("a 503 from speak is retried and plays", { timeout: 5000 }, async () => {
  const { radio, calls, state } = loadRadio(freshState({ speak: "503-then-ok" }));
  assert.equal(await radio.speakIfRadio(line("evt-speak-503", {
    clips: [],
    dynamic: true,
    text: "Gap is stable.",
  })), true);
  assert.equal(state.speakTries, 2);
  assert.equal(count(calls, "speak"), 2);
  assert.equal(count(calls, "event"), 1);
});

test("503 speak retry keeps the first event claim", { timeout: 5000 }, async () => {
  const { radio, calls } = loadRadio(freshState({
    speak: "503-then-ok",
    eventClaim: "duplicate-second",
  }));
  assert.equal(await radio.speakIfRadio(talkbackAnswer("ans-503-claim")), true);
  assert.equal(count(calls, "event"), 1);
  assert.equal(count(calls, "speak"), 2);
  const skipped = calls.filter((call) => endpoint(call.url) === "playback" && call.body.playback === "skipped");
  assert.equal(skipped.length, 0);
});

test("ack audio starts before answer while speak is in flight", { timeout: 5000 }, async () => {
  const state = freshState({ speak: "slow", speakDelayMs: 200 });
  const { radio, calls } = loadRadio(state);
  const answerId = "ans-order";
  const ackId = "ack-order";
  const answerPromise = radio.speakIfRadio(talkbackAnswer(answerId));
  for (let i = 0; i < 100 && count(calls, "speak") < 1; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(count(calls, "speak"), 1);
  state.nextRenderEventId = ackId;
  const ackPromise = radio.speakIfRadio(talkbackAck(ackId, answerId));
  assert.equal(await ackPromise, true);
  assert.equal(await answerPromise, true);
  assert.deepEqual(state.audioPlayOrder, [ackId, answerId]);
  assert.equal(state.audios, 2);
});

test("prefetched talkback is not played when revalidate fails before audio", { timeout: 5000 }, async () => {
  const { radio, calls, state } = loadRadio(freshState({ revalidate: "deny-before-play" }));
  const row = talkbackAnswer("ans-stale-prefetch");
  assert.equal(await radio.speakIfRadio(row), false);
  assert.equal(count(calls, "speak"), 1);
  assert.equal(state.audios, 0);
  const secondRevalidate = calls.filter((call) => endpoint(call.url) === "revalidate");
  assert.equal(secondRevalidate.length, 2);
});

test("critical preempts answer synthesis and still plays", { timeout: 5000 }, async () => {
  const state = freshState({ speak: "slow", speakDelayMs: 300 });
  const { radio, calls } = loadRadio(state);
  const answerId = "ans-critical-synth";
  const slow = radio.speakIfRadio(talkbackAnswer(answerId));
  for (let i = 0; i < 60 && count(calls, "speak") < 1; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  const fast = radio.speakIfRadio(line("crit-during-synth", { event_id: "crit-during-synth", action: "BOX" }));
  assert.equal(await fast, true);
  assertNotPlayed(await slow);
  assert.equal(count(calls, "render"), 1);
});

test("terminal speak 409 is not requested again on poll", { timeout: 5000 }, async () => {
  const { radio, calls } = loadRadio(freshState({ speak: "409" }));
  const row = talkbackAnswer("ans-speak-409");
  assertNotPlayed(await radio.speakIfRadio(row));
  const speaksAfter = count(calls, "speak");
  assertNotPlayed(await radio.speakIfRadio(row));
  assert.equal(count(calls, "speak"), speaksAfter);
  assert.equal(count(calls, "event"), 1);
});

test("exhausted claim deny is not retried on every poll", { timeout: 5000 }, async () => {
  const { radio, calls } = loadRadio(freshState({ eventClaim: "deny" }));
  const row = line("evt-poll-deny");
  assert.equal(await radio.speakIfRadio(row), false);
  const eventsAfter = count(calls, "event");
  assert.equal(eventsAfter, 3);
  assert.equal(await radio.speakIfRadio(row), false);
  assert.equal(count(calls, "event"), eventsAfter);
});

test("revalidate without event_id fails closed for talkback", async () => {
  const { radio, calls } = loadRadio(freshState());
  assert.equal(await radio.speakIfRadio({
    speak: true,
    kind: "talkback",
    dynamic: true,
    clips: [],
    text: "Copy.",
    emitted_utc: new Date().toISOString(),
  }), false);
  assert.equal(count(calls, "speak"), 0);
});

test("revalidate errors fail closed for talkback but not for critical", { timeout: 3000 }, async () => {
  const state = freshState({ revalidate: "http" });
  const { radio, calls } = loadRadio(state);
  assert.equal(await radio.speakIfRadio(talkbackAnswer("ans-reval")), false);
  assert.equal(count(calls, "speak"), 0);
  assert.equal(await radio.speakIfRadio(line("evt-box-reval", { kind: "lap_radio", action: "BOX" })), true);
  assert.equal(count(calls, "render"), 1);
});

test("critical radio cuts a playing talkback ack", { timeout: 3000 }, async () => {
  const state = freshState({ audioMode: "hold" });
  const { radio, calls } = loadRadio(state);
  const slow = radio.speakIfRadio(talkbackAck("ack-cut", "ans-cut"));
  for (let i = 0; i < 80 && state.audios < 1; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(state.audios, 1);
  const fast = radio.speakIfRadio(line("crit-over-ack", { event_id: "crit-over-ack", action: "BOX" }));
  state.audioMode = "end";
  releaseHeld(state);
  assert.equal(await fast, true);
  assert.equal(await slow, false);
  assert.equal(count(calls, "render"), 2);
});

test("talkback ack is not replayed after reload once audio started", async () => {
  const storage = memoryStorage();
  const ack = talkbackAck("ack-reload", "ans-reload");
  const first = loadRadio(freshState(), { storage });
  assert.equal(storage.getItem("raceRadioSpokenEventIds"), null);
  assert.equal(await first.radio.speakIfRadio(ack), true);
  const stored = JSON.parse(storage.getItem("raceRadioSpokenEventIds") || "[]");
  assert.deepEqual(stored, ["ack-reload"]);
  const second = loadRadio(freshState(), { storage });
  assert.equal(await second.radio.speakIfRadio(ack), false);
  assert.equal(count(second.calls, "event"), 0);
});

test("speak request carries kind and priority", async () => {
  const { radio, calls } = loadRadio(freshState());
  await radio.speakIfRadio(line("evt-speak-meta", {
    kind: "talkback",
    dynamic: true,
    clips: [],
    text: "Copy.",
    priority: 20,
  }));
  const speak = calls.find((call) => endpoint(call.url) === "speak");
  assert.ok(speak);
  assert.equal(speak.body.kind, "talkback");
  assert.equal(speak.body.priority, 20);
  assert.equal(speak.body.text, "Copy.");
  assert.equal(speak.body.event_id, "evt-speak-meta");
});
