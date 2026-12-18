import { describe, expect, it } from "vitest";

import { rhythmOf } from "../schedule/fixtures.test-support.js";
import { MAX_BOUNDARY_WAIT_MS, MAX_FADE_MS, fadeWeight, planCrossFade } from "./cross-fade.js";
import { fixtureNamed, maxDifference, sampleWindow } from "./ecg-fixtures.test-support.js";
import { createRhythmModel } from "./rhythm-model.js";

const CHANGE_MS = 4000;

function modelOf(
  name: string,
  startedAtMs: number,
  seed = 20,
): ReturnType<typeof createRhythmModel> {
  return createRhythmModel(rhythmOf(fixtureNamed(name), seed, startedAtMs));
}

function firstQrsAtOrAfter(name: string, fromMs: number): number {
  const events = modelOf(name, 0).schedule.beatsBetween(fromMs, fromMs + 3000);
  return events.find((event) => event.qrsMs > 0)?.at ?? Number.NaN;
}

describe("cross-fade plan", () => {
  it("waits for the next QRS onset of the old rhythm", () => {
    const fade = planCrossFade(modelOf("sinus", 0), modelOf("ventricular tachycardia", CHANGE_MS));

    expect(fade.boundaryMs).toBe(firstQrsAtOrAfter("sinus", CHANGE_MS));
    expect(fade.boundaryMs).toBeGreaterThanOrEqual(CHANGE_MS);
    expect(fade.boundaryMs - CHANGE_MS).toBeLessThan(1000);
  });

  it("does not wait for a P wave that is dropped", () => {
    const old = modelOf("mobitz II", 0);
    const fade = planCrossFade(old, modelOf("sinus", CHANGE_MS));
    const events = old.schedule.beatsBetween(CHANGE_MS, CHANGE_MS + 3000);

    expect(fade.boundaryMs).toBe(events.find((event) => event.qrsMs > 0)?.at);
  });

  it("fades over one beat of the new rhythm when that is shorter than 500 ms", () => {
    const fast = planCrossFade(modelOf("sinus", 0), modelOf("ventricular tachycardia", CHANGE_MS));
    const svt = planCrossFade(modelOf("sinus", 0), modelOf("svt", CHANGE_MS));

    expect(fast.durationMs).toBeCloseTo(60_000 / 180, 9);
    expect(svt.durationMs).toBeCloseTo(60_000 / 180, 9);
  });

  it("fades over at most 500 ms for a slower new rhythm", () => {
    const slow = planCrossFade(modelOf("sinus", 0), modelOf("idioventricular", CHANGE_MS));
    const ordinary = planCrossFade(modelOf("sinus", 0), modelOf("sinus", CHANGE_MS));

    expect(slow.durationMs).toBe(MAX_FADE_MS);
    expect(ordinary.durationMs).toBe(MAX_FADE_MS);
  });

  it("changes at once from a continuous rhythm and fades 500 ms into one", () => {
    const fromVf = planCrossFade(modelOf("vf", 0), modelOf("sinus", CHANGE_MS));
    const intoVf = planCrossFade(modelOf("sinus", 0), modelOf("vf", CHANGE_MS));
    const intoAsystole = planCrossFade(modelOf("sinus", 0), modelOf("asystole", CHANGE_MS));

    expect(fromVf.boundaryMs).toBe(CHANGE_MS);
    expect(intoVf.durationMs).toBe(MAX_FADE_MS);
    expect(intoAsystole.durationMs).toBe(MAX_FADE_MS);
  });

  it("gives up waiting after 1500 ms for a very slow old rhythm", () => {
    const slow = createRhythmModel({
      ...rhythmOf(fixtureNamed("idioventricular"), 3, 0),
      rateBpm: 20,
    });
    const quietFrom = Array.from({ length: 40 }, (_, step) => 10_000 + step * 100).find((fromMs) =>
      slow.schedule
        .beatsBetween(fromMs, fromMs + MAX_BOUNDARY_WAIT_MS)
        .every((event) => event.qrsMs === 0),
    );

    expect(quietFrom).toBeDefined();
    const fade = planCrossFade(slow, modelOf("sinus", quietFrom ?? 0));
    expect(fade.boundaryMs).toBe((quietFrom ?? 0) + MAX_BOUNDARY_WAIT_MS);
  });
});

describe("fade weight", () => {
  const fade = { boundaryMs: 1000, durationMs: 400 };

  it("is 0 before the boundary and 1 after the fade", () => {
    expect(fadeWeight(fade, 0)).toBe(0);
    expect(fadeWeight(fade, 1000)).toBe(0);
    expect(fadeWeight(fade, 1400)).toBe(1);
    expect(fadeWeight(fade, 99_999)).toBe(1);
  });

  it("passes smoothly through one half in the middle", () => {
    expect(fadeWeight(fade, 1200)).toBeCloseTo(0.5, 12);
  });

  it("rises monotonically and starts and ends flat", () => {
    const weights = Array.from({ length: 401 }, (_, step) => fadeWeight(fade, 1000 + step));

    expect(
      weights.every((weight, index) => index === 0 || weight >= (weights.at(index - 1) ?? 0)),
    ).toBe(true);
    expect(weights.at(1) ?? 1).toBeLessThan(1e-4);
    expect(1 - (weights.at(-2) ?? 0)).toBeLessThan(1e-4);
  });
});

describe("changing the signal", () => {
  const previous = rhythmOf(fixtureNamed("sinus"), 20, 0);
  const current = rhythmOf(fixtureNamed("ventricular tachycardia"), 21, CHANGE_MS);
  const plan = planCrossFade(createRhythmModel(previous), createRhythmModel(current));
  const fadeEndMs = plan.boundaryMs + plan.durationMs;
  const rateHz = 250;

  function changed(t0Ms: number, durationMs: number): Float32Array {
    return sampleWindow(current, t0Ms, durationMs, "II", { previousRhythm: previous });
  }

  it("keeps drawing the old rhythm until the boundary", () => {
    const duration = plan.boundaryMs - 2000;

    expect(maxDifference(changed(2000, duration), sampleWindow(previous, 2000, duration))).toBe(0);
  });

  it("draws the new rhythm alone after the fade", () => {
    const start = Math.ceil(fadeEndMs / 4) * 4 + 40;
    const duration = 3000;

    expect(maxDifference(changed(start, duration), sampleWindow(current, start, duration))).toBe(0);
  });

  it("mixes the two with the fade weight in between", () => {
    const start = Math.ceil(plan.boundaryMs / 4) * 4;
    const count = Math.round((plan.durationMs * rateHz) / 1000);
    const duration = (count * 1000) / rateHz;
    const mixed = changed(start, duration);
    const old = sampleWindow(previous, start, duration);
    const now = sampleWindow(current, start, duration);

    for (const [index, value] of mixed.entries()) {
      const weight = fadeWeight(plan, start + index * 4);
      const expected = (1 - weight) * (old.at(index) ?? 0) + weight * (now.at(index) ?? 0);
      expect(Math.abs(value - expected)).toBeLessThan(1e-6);
    }
  });

  it("has no jump at the boundary: the first samples of the fade follow the old rhythm", () => {
    const start = Math.floor(plan.boundaryMs / 4) * 4 - 40;
    const mixed = changed(start, 200);
    const old = sampleWindow(previous, start, 200);

    expect(maxDifference(mixed.slice(0, 10), old.slice(0, 10))).toBeLessThan(1e-6);
  });

  it("gives the same signal for a window that lies across the fade as for its parts", () => {
    const start = Math.floor(plan.boundaryMs / 4) * 4 - 400;
    const whole = changed(start, 2000);
    const parts = [changed(start, 500), changed(start + 500, 1500)];

    expect(maxDifference(whole, [...(parts[0] ?? []), ...(parts[1] ?? [])])).toBeLessThan(1e-6);
  });

  it("changes at once out of a continuous rhythm", () => {
    const vf = rhythmOf(fixtureNamed("vf"), 22, 0);
    const sinus = rhythmOf(fixtureNamed("sinus"), 23, CHANGE_MS);
    const mixed = sampleWindow(sinus, 3000, 3000, "II", { previousRhythm: vf });

    expect(maxDifference(mixed.slice(0, 250), sampleWindow(vf, 3000, 1000))).toBe(0);
    expect(maxDifference(mixed.slice(375), sampleWindow(sinus, 4500, 1500))).toBe(0);
  });
});
