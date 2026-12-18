import { describe, expect, it } from "vitest";

import { applyCommand } from "./apply-command.js";
import { fixtureContext, sinusPatient } from "./fixtures.test-support.js";
import { activeTrends } from "./trends.js";

describe("activeTrends", () => {
  it("lists nothing for a patient whose vitals hold", () => {
    expect(activeTrends(sinusPatient(), 0)).toEqual([]);
    expect(activeTrends(sinusPatient(), 60_000)).toEqual([]);
  });

  it("lists a vital that moves, with its target and the end of the transition", () => {
    const { context, clock } = fixtureContext();
    clock.advanceTo(10_000);
    const state = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { hr: 0 }, transitionMs: 42_000 },
      context,
    );

    expect(activeTrends(state, 10_000)).toEqual([{ vital: "hr", to: 0, endsAtMs: 52_000 }]);
    expect(activeTrends(state, 30_000)).toEqual([{ vital: "hr", to: 0, endsAtMs: 52_000 }]);
  });

  it("drops a vital at the moment it reaches its target", () => {
    const { context, clock } = fixtureContext();
    clock.advanceTo(10_000);
    const state = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { spo2: 80 }, transitionMs: 5_000 },
      context,
    );

    expect(activeTrends(state, 14_999)).toHaveLength(1);
    expect(activeTrends(state, 15_000)).toEqual([]);
  });

  it("does not list a change that happens at once", () => {
    const { context } = fixtureContext();
    const state = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { hr: 30 }, transitionMs: 0 },
      context,
    );

    expect(activeTrends(state, 0)).toEqual([]);
  });

  it("does not list a transition between equal values", () => {
    const { context } = fixtureContext();
    const base = sinusPatient();
    const state = applyCommand(
      base,
      { type: "setVitals", vitals: { hr: base.vitals.hr.to }, transitionMs: 9_000 },
      context,
    );

    expect(activeTrends(state, 0)).toEqual([]);
  });

  it("lists several vitals in the order of the vital list", () => {
    const { context } = fixtureContext();
    const state = applyCommand(
      sinusPatient(),
      {
        type: "setVitals",
        vitals: { spo2: 70, hr: 150, temperatureC: 33.04 },
        transitionMs: 8_000,
      },
      context,
    );

    expect(activeTrends(state, 0).map((trend) => trend.vital)).toEqual([
      "hr",
      "spo2",
      "temperatureC",
    ]);
  });

  it("rounds the target like the snapshot does", () => {
    const { context } = fixtureContext();
    const state = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { temperatureC: 33.04 }, transitionMs: 8_000 },
      context,
    );

    expect(activeTrends(state, 0)).toEqual([{ vital: "temperatureC", to: 33, endsAtMs: 8_000 }]);
  });

  it("lists a transition that has not started yet", () => {
    const state = sinusPatient();
    const hr = { ...state.vitals.hr, from: 80, to: 40, startMs: 5_000, durationMs: 3_000 };
    const scheduled = { ...state, vitals: { ...state.vitals, hr } };

    expect(activeTrends(scheduled, 1_000)).toEqual([{ vital: "hr", to: 40, endsAtMs: 8_000 }]);
  });

  it("does not change the patient", () => {
    const state = sinusPatient();
    const copy = structuredClone(state);
    activeTrends(state, 5);
    expect(state).toEqual(copy);
  });
});
