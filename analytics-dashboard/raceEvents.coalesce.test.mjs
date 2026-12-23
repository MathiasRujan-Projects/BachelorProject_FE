import assert from "node:assert/strict";
import test from "node:test";
import { coalesceFormationPeriods, formatPeriodLapSpan } from "./src/util/raceEvents.ts";

const formation = (start, end, lap, label = "Formation lap") => ({
  kind: "formation_safety_car",
  start,
  end,
  lap,
  label,
});

test("coalesces consecutive 1s formation lap pulses into one span", () => {
  const pulses = [];
  for (let i = 0; i < 60; i++) {
    pulses.push(formation(100 + i, 101 + i, 1));
  }
  pulses.push({ kind: "yellow", start: 220, end: 240, lap: 2, label: "Yellow flag" });

  const merged = coalesceFormationPeriods(pulses);
  const formationSpans = merged.filter((p) => p.kind === "formation_safety_car");

  assert.equal(formationSpans.length, 1);
  assert.equal(formationSpans[0].start, 100);
  assert.equal(formationSpans[0].end, 160);
  assert.equal(formationSpans[0].end - formationSpans[0].start, 60);
  assert.equal(merged.some((p) => p.kind === "yellow"), true);
});

test("coalesces formation laps within 10s gap across laps", () => {
  const merged = coalesceFormationPeriods([
    formation(0, 1, 1),
    formation(5, 6, 1),
    formation(9, 55, 2),
    { kind: "lights_out", start: 60, end: 60, lap: 2, label: "Lights out" },
  ]);
  const f = merged.filter((p) => p.kind === "formation_safety_car");
  assert.equal(f.length, 1);
  assert.equal(f[0].start, 0);
  assert.equal(f[0].end, 55);
  const span = formatPeriodLapSpan({ ...f[0], start: f[0].start, end: f[0].end });
  assert.equal(span, "Lap 1–2");
});

test("does not merge formation laps separated by more than 10s", () => {
  const merged = coalesceFormationPeriods([formation(0, 1, 1), formation(20, 80, 3)]);
  assert.equal(merged.filter((p) => p.kind === "formation_safety_car").length, 2);
});