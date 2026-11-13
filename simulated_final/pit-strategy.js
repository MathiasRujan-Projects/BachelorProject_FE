/*
 * Live pit strategy card. Draws the Phase 5 operational plan from GET /api/race-engineer/brief:
 * completed and active stints from brief.strategy.timeline (stored laps), planned stints from the
 * same timeline (Phase 5 stops). It never reads the Phase 10 shadow search.
 *
 * Tyre art: the active stint uses the live UDP visual compound. Every other stint uses the
 * session's own label from cost_basis.tyre_labels. Without a label the C-number is shown on a
 * neutral placeholder: a C-number is not a soft / medium / hard on every weekend.
 */

const LABEL_VISUAL = { softs: 16, mediums: 17, hards: 18, inters: 7, wets: 8 };
const LABEL_NAME = { softs: "Soft", mediums: "Medium", hards: "Hard", inters: "Inter", wets: "Wet" };
const SPIN_S = 10;
const GLOW_MS = 4800;
const STALE_MS = 15 * 60 * 1000;
const POLL_MS = 2500;
const NEUTRAL = "#8c95a8";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export function parseUtc(text) {
  if (!text) return null;
  const t = Date.parse(String(text).replace(" UTC", "Z").replace(" ", "T"));
  return Number.isFinite(t) ? t : null;
}

function labelsOf(strategy) {
  const basis = strategy && typeof strategy.cost_basis === "object" ? strategy.cost_basis : null;
  return basis && basis.tyre_labels && typeof basis.tyre_labels === "object" ? basis.tyre_labels : {};
}

function visualOfLabel(label) {
  const v = LABEL_VISUAL[String(label || "").toLowerCase()];
  return v === undefined ? null : v;
}

/** "Medium · C4" when the session labels it, otherwise the C-number alone. */
export function compoundText(code, cName, labels) {
  const label = code == null ? null : labels[String(code)];
  const fam = LABEL_NAME[String(label || "").toLowerCase()];
  if (fam && cName) return `${fam} · ${cName}`;
  return fam || cName || (code == null ? "Unknown" : `code ${code}`);
}

function entriesFrom(strategy, live) {
  const labels = labelsOf(strategy);
  const timeline = strategy.timeline && Array.isArray(strategy.timeline.entries) ? strategy.timeline : null;
  let raw;
  let historyComplete = false;
  let historyReason = "brief_without_timeline";
  if (timeline) {
    raw = timeline.entries;
    historyComplete = !!timeline.history_complete;
    historyReason = timeline.history_reason || null;
  } else if (Array.isArray(strategy.stints)) {
    raw = strategy.stints.map((st, i) => ({
      status: i === 0 ? "active" : "planned",
      compound: st.compound,
      compound_name: st.compound_name,
      visual: st.compound == null ? null : labels[String(st.compound)],
      start_lap: i === 0 ? null : st.start_lap,
      end_lap: st.end_lap,
      laps: i === 0 ? null : st.laps,
      start_boundary: i === 0 ? null : "planned",
      end_boundary: st.pit_after ? "planned" : "finish",
    }));
  } else {
    return null;
  }
  let pitSinceBrief = false;
  const entries = raw.map((e) => {
    let visualId = visualOfLabel(e.visual);
    if (e.status === "active" && live.visualId != null) {
      if (visualId != null && visualId !== live.visualId) pitSinceBrief = true;
      else visualId = live.visualId;
    }
    return {
      status: e.status,
      compound: e.compound ?? null,
      name: compoundText(e.compound, e.compound_name, labels),
      cName: e.compound_name || null,
      visualId,
      start: num(e.start_lap),
      end: num(e.end_lap),
      laps: num(e.laps),
      startKind: e.start_boundary || null,
      endKind: e.end_boundary || null,
    };
  });
  return { entries, historyComplete, historyReason, pitSinceBrief, labels };
}

/**
 * Everything the card shows, from one brief. ``live`` = { visualId, lap } from telemetry.
 * ``opts`` = { now, switchAt } where switchAt is when the telemetry session last changed.
 */
export function buildModel(brief, live = {}, opts = {}) {
  const now = opts.now ?? Date.now();
  if (!brief || typeof brief !== "object") return { state: "waiting", message: "Engineer brief unavailable." };
  const strategy = brief.strategy && typeof brief.strategy === "object" ? brief.strategy : {};
  const session = brief.session_uid == null ? null : String(brief.session_uid);
  const completed = num(brief.lap);
  const base = { session, completed, total: num(strategy.total_laps ?? strategy.timeline?.total_laps) };
  if (completed == null) return { ...base, state: "waiting", message: "Waiting for the first completed lap." };
  const updated = parseUtc(brief.updated_utc);
  if (opts.switchAt && updated != null && updated < opts.switchAt - 2000) {
    return { ...base, state: "waiting", message: "New session. Waiting for its first engineer brief." };
  }
  const liveLap = num(live.lap);
  if ((updated != null && now - updated > STALE_MS) || (liveLap && (completed < liveLap - 3 || completed >= liveLap + 1))) {
    return { ...base, state: "stale", message: `Last brief is from lap ${completed}${brief.updated_utc ? ` (${String(brief.updated_utc).slice(11, 16)} UTC)` : ""}. Not current.` };
  }
  if (strategy.track) {
    return {
      ...base,
      state: "track",
      period: strategy.period || brief.track?.phase || null,
      message: strategy.callout || strategy.plan || "Track status call. Green-flag plan is suspended.",
    };
  }
  if (!Object.keys(strategy).length && brief.track && brief.track.kind) {
    return { ...base, state: "track", period: brief.track.phase || null, message: `Track status: ${brief.track.phase || brief.track.kind}. The plan returns after the next green lap.` };
  }
  const timeline = strategy.timeline;
  if (!strategy.available) {
    if (timeline && timeline.finished && Array.isArray(timeline.entries) && timeline.entries.length) {
      const built = entriesFrom(strategy, live);
      return { ...base, ...built, state: "finished", stops: [], message: "Chequered flag." };
    }
    const reason = typeof strategy.reason === "string" && strategy.reason ? strategy.reason : "No operational plan yet.";
    return { ...base, state: "unavailable", message: reason === "total laps unknown" ? "Race distance unknown. No plan is drawn." : reason };
  }
  if (base.total == null) return { ...base, state: "unavailable", message: "Race distance unknown. No plan is drawn." };
  const built = entriesFrom(strategy, live);
  if (!built || !built.entries.length || built.entries.some((e) => e.status !== "completed" && e.end == null)) {
    return { ...base, state: "unavailable", message: "The brief does not list its stints." };
  }
  const stops = (Array.isArray(strategy.stops) ? strategy.stops : []).map((s) => ({
    lap: num(s.lap),
    compound: s.compound ?? null,
    name: compoundText(s.compound, s.compound_name, built.labels),
  }));
  return {
    ...base,
    ...built,
    state: "ready",
    noTelemetry: liveLap == null,
    stops,
    call: strategy.call || null,
    callout: strategy.callout || null,
  };
}

/** What changed between two ready plans of the same session. Stops already made are not a change. */
export function diffPlans(prev, next) {
  if (!prev || !next || prev.state !== "ready" || next.state !== "ready" || prev.session !== next.session) return null;
  const pending = prev.stops.filter((s) => s.lap != null && s.lap > next.completed);
  const active = next.entries.findIndex((e) => e.status === "active");
  const a = active < 0 ? 0 : active;
  const n = next.stops;
  const raceStop = (i) => (next.historyComplete ? `Stop ${a + i + 1}` : `Next stop ${i + 1}`);
  const glow = [];
  const changes = [];
  if (pending.length === n.length) {
    n.forEach((stop, i) => {
      const old = pending[i];
      if (old.lap !== stop.lap) {
        changes.push(`${raceStop(i)}: L${old.lap} → L${stop.lap} (${stop.lap - old.lap > 0 ? "+" : ""}${stop.lap - old.lap})`);
        glow.push(`line-${a + i}`, `pit-${a + i + 1}`);
      }
      if (String(old.compound) !== String(stop.compound)) {
        changes.push(`${raceStop(i)} tyre: ${old.name} → ${stop.name}`);
        glow.push(`tyre-${a + i + 1}`);
      }
    });
  } else {
    const laps = (list) => (list.length ? list.map((s) => `L${s.lap}`).join(" / ") : "no stop");
    changes.push(`${pending.length} → ${n.length} stop${n.length === 1 ? "" : "s"} · ${laps(pending)} → ${laps(n)}`);
    for (let k = a; k < next.entries.length; k += 1) glow.push(`line-${k}`, `tyre-${k}`, `pit-${k}`);
    glow.push("flag");
  }
  if (!changes.length) return null;
  return { changes, glow: new Set(glow), countChanged: pending.length !== n.length, from: pending.length, to: n.length };
}

function planSummary(model) {
  if (model.state === "finished") return "FINISHED";
  const n = model.stops.length;
  if (!n) return "NO STOP · TO THE FLAG";
  return `${n} STOP${n === 1 ? "" : "S"} LEFT · BOX ${model.stops.map((s) => `L${s.lap}`).join(" / ")}`;
}

function rangeText(e, completed) {
  if (e.start != null && e.end != null) return `L${e.start}–L${e.end}`;
  if (e.end != null) return `to L${e.end}`;
  if (e.start != null) return `from L${e.start}`;
  return "";
}

function lapsText(e, completed) {
  if (e.laps != null) return `${e.laps} LAP${e.laps === 1 ? "" : "S"}`;
  if (e.status === "active" && e.end != null && completed != null) {
    const left = Math.max(0, e.end - completed);
    return `${left} TO GO`;
  }
  return "— LAPS";
}

export class PitStrategyCard {
  constructor(host, { api, tyresPath, compounds, colors, fixture = null }) {
    this.host = host;
    this.api = api;
    this.tyres = tyresPath;
    this.compounds = compounds;
    this.colors = colors;
    this.fixture = fixture;
    this.mode = "off";
    this.token = 0;
    this.inflight = false;
    this.brief = null;
    this.prevPlan = null;
    this.glow = null;
    this.toast = null;
    this.glowTimer = null;
    this.live = { visualId: null, lap: null, session: null };
    this.switchAt = 0;
    this.lastHtml = "";
    this.demoState = null;
    this.demoScenario = "initial";
    this.demoStep = 0;
    this.host.addEventListener("click", (event) => this.onDemoEvent(event));
    this.host.addEventListener("change", (event) => this.onDemoEvent(event));
    if (this.fixture) this.setMode("live");
    else this.renderOff();
    setInterval(() => this.poll(), POLL_MS);
  }

  /**
   * "live" reads the engineer brief. "demo" draws a local simulated strategy and never
   * touches the backend. "off" is the test source: no plan, and no leftover demo state.
   * A ?pitFixture= link stays on its fixture either way.
   */
  setMode(mode) {
    if (this.fixture) mode = "live";
    if (mode !== "live" && mode !== "demo") mode = "off";
    if (mode === this.mode) return;
    this.mode = mode;
    this.token += 1;
    this.brief = null;
    this.prevPlan = null;
    this.glow = null;
    this.toast = null;
    this.demoState = null;
    clearTimeout(this.glowTimer);
    if (mode === "live") {
      this.renderMessage({ state: "waiting", message: "Reading the engineer brief…" });
      void this.poll();
    } else if (mode === "demo") {
      this.demoScenario = "initial";
      this.demoStep = 0;
      this.demoState = scenarioPlan("initial");
      this.apply(this.demoBrief(), true);
    } else {
      this.renderOff();
    }
  }

  /** @deprecated use setMode. Kept so a live/off switch cannot leave the demo plan on screen. */
  setEnabled(on) {
    this.setMode(on ? "live" : "off");
  }

  /** Called from the render loop. Cheap unless the session or the fitted tyre changed. */
  setLive({ session, visualId, lap }) {
    if (this.mode !== "live" || this.fixture) return;
    const key = session == null ? null : String(session);
    const v = this.compounds[Number(visualId)] ? Number(visualId) : null;
    const l = num(lap);
    if (key !== this.live.session) {
      const first = this.live.session == null;
      this.live.session = key;
      if (!first) {
        this.switchAt = Date.now();
        this.token += 1;
        this.brief = null;
        this.prevPlan = null;
        this.glow = null;
        this.toast = null;
        if (!this.fixture) this.renderMessage({ state: "waiting", message: "New session. Waiting for its first engineer brief." });
      }
    }
    if (v !== this.live.visualId || l !== this.live.lap) {
      this.live.visualId = v;
      this.live.lap = l;
      if (this.brief) this.apply(this.brief, false);
    }
  }

  async poll() {
    if (this.mode !== "live" || this.inflight) return;
    if (this.fixture) {
      this.apply(this.fixture.brief(Date.now()), true);
      return;
    }
    this.inflight = true;
    const token = this.token;
    try {
      const res = await fetch(`${this.api}/api/race-engineer/brief`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const brief = await res.json();
      if (token !== this.token || this.mode !== "live") return;
      this.apply(brief, true);
    } catch {
      if (token === this.token && this.mode === "live") this.renderMessage({ state: "waiting", message: "Engineer brief unavailable (backend on port 8000)." });
    } finally {
      this.inflight = false;
    }
  }

  apply(brief, fresh, toastText) {
    this.brief = brief;
    const live = this.fixture ? this.fixture.live : this.mode === "demo" ? this.demoLive() : this.live;
    const model = buildModel(brief, live, { switchAt: this.fixture || this.mode === "demo" ? 0 : this.switchAt });
    if (fresh && model.state === "ready") {
      // Demo revisions use the same diff as a live brief. Nothing here is a second animation.
      const diff = diffPlans(this.prevPlan, model);
      if (diff) {
        const until = Date.now() + GLOW_MS;
        this.glow = { keys: diff.glow, until, countChanged: diff.countChanged };
        this.toast = { text: toastText || diff.changes.join(" · "), until };
      }
      this.prevPlan = model;
    }
    if (model.state !== "ready" && model.state !== "finished") this.renderMessage(model);
    else this.renderPlan(model);
  }

  renderOff() {
    this.renderMessage({ state: "off", message: "Operational plan is shown on Live data. Test data does not read the engineer brief." });
  }

  head(model, summary) {
    const lap = model.completed != null && model.total != null ? `LAP ${Math.min(model.completed + 1, model.total)}/${model.total}` : "";
    const demo = this.mode === "demo" && !this.fixture;
    const tag = this.fixture
      ? '<span class="pit-tag pit-tag--fixture">FIXTURE</span>'
      : demo
        ? '<span class="pit-tag pit-tag--demo">SIMULATED</span>'
        : '<span class="pit-tag">PHASE 5 · OPERATIONAL</span>';
    const title = demo ? "Demo strategy" : "Pit strategy";
    return `<div class="pit-head">
      <span class="pit-title">${title}</span>
      <span class="pit-summary">${esc(summary)}</span>
      <span class="pit-toast" data-role="toast"></span>
      <span class="pit-lap mono">${esc(lap)}</span>
      ${tag}
    </div>`;
  }

  renderMessage(model) {
    const kind = model.state === "track" ? ` pit-card--track pit-period--${esc(String(model.period || "sc").toLowerCase())}` : "";
    const html = `<div class="pit-card pit-card--${esc(model.state)}${kind}">
      ${this.head(model, model.state === "track" ? "RACE CONTROL" : model.state === "stale" ? "STALE BRIEF" : model.state === "off" ? "LIVE ONLY" : "NO PLAN")}
      <div class="pit-empty">${esc(model.message || "")}</div>
    </div>`;
    this.write(html);
  }

  tyreHtml(e, i) {
    const comp = e.visualId != null ? this.compounds[e.visualId] : null;
    const art = comp
      ? `<img class="pit-tyre__img" src="${this.tyres}${comp.img}" alt="${esc(comp.name)}" draggable="false" />`
      : `<span class="pit-tyre__ph">${esc(e.cName || "?")}</span>`;
    const badge = e.status === "completed" ? '<i class="pit-tyre__done" aria-hidden="true">✓</i>' : "";
    return `<div class="pit-tyre is-${e.status}" data-glow="tyre-${i}" title="${esc(e.name)} · ${esc(e.status)}">${art}${badge}</div>`;
  }

  renderPlan(model) {
    const entries = model.entries;
    const html = [];
    if (!model.historyComplete) {
      html.push(`<div class="pit-gap" title="${esc(model.historyReason || "")}"><span>EARLIER<br>STINTS</span><i></i></div>`);
    }
    entries.forEach((e, i) => {
      const color = e.visualId != null ? this.colors[e.visualId] || NEUTRAL : NEUTRAL;
      const flex = Math.max(3, e.laps ?? (e.end != null && model.completed != null ? e.end - model.completed : 6));
      let progress = 0;
      if (e.status === "completed") progress = 100;
      else if (e.status === "active" && e.start != null && e.laps) progress = Math.max(0, Math.min(100, ((model.completed - e.start + 1) / e.laps) * 100));
      const prev = entries[i - 1];
      const pitLabel = i > 0 && prev && prev.end != null
        ? `<span class="pit-box is-${prev.endKind === "observed" ? "done" : "plan"}" data-glow="pit-${i}">${prev.endKind === "observed" ? "PIT" : "BOX"} L${prev.end}</span>`
        : `<span class="pit-box is-start">${i === 0 && e.startKind === "race_start" ? "START" : "&nbsp;"}</span>`;
      html.push(`<div class="pit-stint is-${e.status}" style="flex:${flex} 1 0;--c:${color}">
        <div class="pit-node">${pitLabel}${this.tyreHtml(e, i)}<span class="pit-name">${esc(e.name)}</span></div>
        <div class="pit-line${e.visualId == null ? " is-neutral" : ""}" data-glow="line-${i}">
          <span class="pit-laps mono">${esc(lapsText(e, model.completed))}</span>
          <i class="pit-line__bar"><b style="width:${progress.toFixed(1)}%"></b></i>
          <span class="pit-range mono">${esc(rangeText(e, model.completed))}</span>
        </div>
      </div>`);
    });
    html.push('<div class="pit-flag" data-glow="flag" title="Chequered flag"><span class="pit-flag__cloth"></span><span class="pit-flag__label mono">' +
      (model.total != null ? `L${model.total}` : "") + "</span></div>");
    const notes = [];
    if (!model.historyComplete) notes.push("Partial history: earlier stints are not in the stored laps, so only the active and planned stints are drawn.");
    if (model.noTelemetry && !this.fixture && this.mode !== "demo") notes.push("No live telemetry: this is the last brief the engineer wrote.");
    if (model.pitSinceBrief) notes.push("Pit stop since the last brief. The plan updates when this lap is completed.");
    if (model.state === "ready" && model.callout && this.mode !== "demo") notes.push(model.callout);
    const foot = notes.length ? `<div class="pit-foot">${notes.map(esc).join(" · ")}</div>` : "";
    const demoClass = this.mode === "demo" && !this.fixture ? " pit-card--demo" : "";
    const card = `<div class="pit-card pit-card--${model.state}${demoClass}${this.glow && this.glow.countChanged ? " pit-card--revised" : ""}">
      ${this.head(model, planSummary(model))}
      <div class="pit-row">${html.join("")}</div>
      ${foot}
      ${this.demoControls()}
    </div>`;
    this.write(card);
  }

  demoControls() {
    if (this.mode !== "demo" || this.fixture) return "";
    const options = [
      ["initial", "Initial strategy"],
      ["pit", "Pit lap changed"],
      ["compound", "Compound changed"],
      ["extra", "Extra pit stop added"],
      ["removed", "Pit stop removed"],
      ["advance", "Advance to next stint"],
      ["reset", "Reset"],
    ];
    if (this.demoScenario === "sequenced") {
      const compound = options.findIndex((option) => option[0] === "compound");
      options.splice(compound, 1, ["sequenced", "Compound changed"]);
    }
    const done = this.demoStep >= 2;
    return `<div class="pit-demo">
      <button type="button" data-demo="simulate"${done ? " disabled" : ""}>${done ? "Revisions shown" : "Simulate strategy change"}</button>
      <label>Scenario
        <select data-demo-scenario aria-label="Demo scenario">
          ${options.map(([value, label]) => `<option value="${value}"${value === this.demoScenario ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </label>
    </div>`;
  }

  onDemoEvent(event) {
    if (this.mode !== "demo" || this.fixture) return;
    if (event.type === "click") {
      const button = event.target.closest("[data-demo='simulate']");
      if (!button || button.disabled) return;
      if (this.demoStep >= 2) return;
      if (this.demoStep === 0) {
        const fromInitial = this.demoScenario === "initial" && this.demoState.active === 0;
        this.present("pit", 1, fromInitial ? "Pit stop moved: L16 → L19 (+3 laps)" : null);
      } else {
        this.present("sequenced", 2, null);
      }
      return;
    }
    const select = event.target.matches?.("[data-demo-scenario]") ? event.target : null;
    if (!select) return;
    const value = select.value;
    if (value === "advance") {
      this.demoState = advancePlan(this.demoState);
      this.glow = null;
      this.toast = null;
      this.apply(this.demoBrief(), true);
      return;
    }
    if (value === "reset" || value === "initial") {
      // Restoring the opening plan is not a revision, so it does not glow.
      this.prevPlan = null;
      this.glow = null;
      this.toast = null;
      clearTimeout(this.glowTimer);
      this.present("initial", 0, null);
      return;
    }
    if (value === "pit") {
      const fromInitial = this.demoScenario === "initial" && this.demoState.active === 0;
      this.present("pit", 1, fromInitial ? "Pit stop moved: L16 → L19 (+3 laps)" : null);
      return;
    }
    if (value === "compound" || value === "extra" || value === "removed" || value === "sequenced") {
      this.present(value, value === "sequenced" ? 2 : 0, null);
    }
  }

  /** Show one local demo plan. Glow and wording come from diffPlans inside apply. */
  present(name, step, toastText) {
    this.demoScenario = name;
    this.demoStep = step;
    this.demoState = scenarioPlan(name);
    this.apply(this.demoBrief(), true, toastText);
  }

  demoBrief() {
    const plan = { ...this.demoState, completed: completedOf(this.demoState) };
    return planBrief(plan, "demo-local", DEMO_TOTAL);
  }

  demoLive() {
    const stint = this.demoState.stints[this.demoState.active];
    return { visualId: LABEL_VISUAL[stint[1]], lap: completedOf(this.demoState) + 1 };
  }

  write(html) {
    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.host.innerHTML = html;
      // A rebuilt tyre continues the same 10 s turn instead of starting again from 0°.
      const spinning = this.host.querySelector(".pit-tyre.is-active .pit-tyre__img");
      if (spinning) spinning.style.animationDelay = `-${((Date.now() / 1000) % SPIN_S).toFixed(2)}s`;
    }
    this.applyGlow();
  }

  applyGlow() {
    const now = Date.now();
    const toastEl = this.host.querySelector('[data-role="toast"]');
    if (this.toast && now < this.toast.until) {
      if (toastEl && toastEl.textContent !== this.toast.text) toastEl.textContent = this.toast.text;
      if (toastEl) toastEl.classList.add("on");
    } else if (toastEl) {
      this.toast = null;
      toastEl.classList.remove("on");
    }
    if (!this.glow) return;
    if (now >= this.glow.until) {
      this.glow = null;
      this.host.querySelectorAll(".pit-glow").forEach((el) => el.classList.remove("pit-glow"));
      this.host.querySelector(".pit-card--revised")?.classList.remove("pit-card--revised");
      return;
    }
    const left = this.glow.until - now;
    const delay = `-${((GLOW_MS - left) / 1000).toFixed(2)}s`;
    for (const key of this.glow.keys) {
      const el = this.host.querySelector(`[data-glow="${key}"]`);
      if (el && !el.classList.contains("pit-glow")) {
        el.style.setProperty("--glow-delay", delay);
        el.classList.add("pit-glow");
      }
    }
    clearTimeout(this.glowTimer);
    this.glowTimer = setTimeout(() => this.applyGlow(), left + 20);
  }
}

/* ─── Deterministic fixtures: ?pitFixture=0..4[&pitChange=1] ───────────────
 * Synthetic briefs in the backend's shape, labelled FIXTURE on the card. They exist to check
 * the drawing for every stop count without the game. They are never shown on Live data.
 */
const FIXTURE_TOTAL = 71;
const FIXTURE_PLANS = {
  // [compound code, session label, laps]; the active stint is index ``active``.
  0: { active: 0, completed: 30, stints: [[18, "hards", 71]] },
  1: { active: 1, completed: 30, stints: [[17, "mediums", 24], [18, "hards", 47]] },
  2: { active: 1, completed: 25, stints: [[16, "softs", 16], [17, "mediums", 27], [18, "hards", 28]] },
  3: { active: 1, completed: 25, stints: [[16, "softs", 16], [17, "mediums", 15], [18, "hards", 18], [16, "softs", 22]] },
  4: { active: 2, completed: 34, stints: [[16, "softs", 12], [17, "mediums", 14], [17, "mediums", 13], [18, "hards", 16], [16, "softs", 16]] },
};
const FIXTURE_LABELS = { 16: "softs", 17: "mediums", 18: "hards" };
const C_NAME = { 16: "C5", 17: "C4", 18: "C3" };

function fixtureEntries(plan) {
  let lap = 0;
  return plan.stints.map(([code, label, laps], i) => {
    const start = lap + 1;
    const end = lap + laps;
    lap = end;
    const status = i < plan.active ? "completed" : i === plan.active ? "active" : "planned";
    return {
      index: i + 1, status, compound: code, compound_name: C_NAME[code], visual: label,
      start_lap: start, end_lap: end, laps,
      start_boundary: i === 0 ? "race_start" : i <= plan.active ? "observed" : "planned",
      end_boundary: i === plan.stints.length - 1 ? "finish" : i < plan.active ? "observed" : "planned",
    };
  });
}

function planBrief(plan, session = "fixture", total = FIXTURE_TOTAL) {
  const entries = fixtureEntries(plan);
  const future = entries.filter((e) => e.status !== "completed");
  const stops = future.slice(0, -1).map((e, i) => ({ lap: e.end_lap, compound: future[i + 1].compound, compound_name: future[i + 1].compound_name }));
  const active = entries[plan.active] || entries[0];
  return {
    updated_utc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
    session_uid: session,
    lap: plan.completed,
    live_lap: plan.completed + 1,
    strategy: {
      available: true,
      lap: plan.completed,
      total_laps: total,
      call: "STAY_OUT",
      stops,
      cost_basis: { current_compound: active.compound, tyre_labels: FIXTURE_LABELS },
      timeline: {
        session_uid: session, completed_lap: plan.completed, total_laps: total,
        history_complete: true, history_reason: null, plan_available: true, finished: false, entries,
      },
    },
  };
}

/* Demo Data only. These plans exist in the browser and are never written or posted. */
const DEMO_TOTAL = FIXTURE_TOTAL;
const DEMO_PRESETS = {
  initial: [[16, "softs", 16], [17, "mediums", 15], [18, "hards", 18], [16, "softs", 22]],
  pit: [[16, "softs", 19], [17, "mediums", 12], [18, "hards", 18], [16, "softs", 22]],
  compound: [[16, "softs", 16], [18, "hards", 15], [18, "hards", 18], [16, "softs", 22]],
  sequenced: [[16, "softs", 19], [18, "hards", 12], [18, "hards", 18], [16, "softs", 22]],
  extra: [[16, "softs", 16], [17, "mediums", 15], [18, "hards", 18], [16, "softs", 11], [17, "mediums", 11]],
  removed: [[16, "softs", 16], [17, "mediums", 15], [18, "hards", 40]],
};

function scenarioPlan(name) {
  const stints = DEMO_PRESETS[name] || DEMO_PRESETS.initial;
  return { stints: stints.map((stint) => stint.slice()), active: 0 };
}

function advancePlan(state) {
  return {
    stints: state.stints.map((stint) => stint.slice()),
    active: Math.min(state.stints.length - 1, state.active + 1),
  };
}

function completedOf(state) {
  const done = state.stints.slice(0, state.active).reduce((sum, stint) => sum + stint[2], 0);
  return state.active === 0 ? 9 : done;
}

/** Variants cycled by &pitChange=1: base, pit lap moved, next compound changed, one stop added. */
function fixtureVariants(base) {
  const moved = structuredClone(base);
  if (moved.stints.length > moved.active + 1) {
    moved.stints[moved.active][2] -= 3;
    moved.stints[moved.active + 1][2] += 3;
  }
  const swapped = structuredClone(moved);
  if (swapped.stints.length > swapped.active + 1) {
    const s = swapped.stints[swapped.active + 1];
    const next = s[0] === 18 ? 17 : 18;
    swapped.stints[swapped.active + 1] = [next, FIXTURE_LABELS[next], s[2]];
  }
  const added = structuredClone(swapped);
  const last = added.stints[added.stints.length - 1];
  if (last[2] >= 12) {
    const half = Math.floor(last[2] / 2);
    added.stints[added.stints.length - 1] = [last[0], last[1], last[2] - half];
    added.stints.push([16, "softs", half]);
  }
  return [base, moved, swapped, added];
}

export function fixtureFromUrl(search) {
  const params = new URLSearchParams(search);
  if (!params.has("pitFixture")) return null;
  const n = Math.max(0, Math.min(4, Number(params.get("pitFixture")) || 0));
  const plan = FIXTURE_PLANS[n];
  const variants = params.get("pitChange") === "1" ? fixtureVariants(plan) : [plan];
  const started = Date.now();
  const visual = LABEL_VISUAL[plan.stints[plan.active][1]];
  return {
    live: { visualId: visual, lap: plan.completed + 1 },
    brief(now) {
      const i = Math.floor((now - started) / 8000) % variants.length;
      return planBrief(variants[i]);
    },
  };
}
