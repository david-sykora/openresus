import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";

import { applyCommand } from "./apply-command.js";
import {
  fixtureContext,
  normalVitals,
  patientStateInit,
  rhythmId,
  sinusPatient,
} from "./fixtures.test-support.js";
import { createPatientState } from "./patient-state.js";
import { isBreathing, respirationSeed } from "./respiration-state.js";
import { updateRespiration } from "./respiration.js";
import { createSnapshot } from "./snapshot.js";

import type { PatientContext } from "./context.js";
import type { PatientState } from "./patient-state.js";

const MAX_SEED = 4_294_967_295;

function setRespiratoryRate(
  state: PatientState,
  context: PatientContext,
  rr: number,
  transitionMs = 0,
): PatientState {
  return applyCommand(state, { type: "setVitals", vitals: { rr }, transitionMs }, context);
}

describe("respirationSeed", () => {
  it("is the same for the same generator and start, and differs between starts", () => {
    const seeds = [0, 1, 2, 3].map((restarts) => respirationSeed(createSeededRng(5), restarts));

    expect(seeds).toEqual(
      [0, 1, 2, 3].map((restarts) => respirationSeed(createSeededRng(5), restarts)),
    );
    expect(new Set(seeds).size).toBe(4);
    for (const seed of seeds) {
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(MAX_SEED);
    }
  });

  it("does not advance the generator it forks from", () => {
    const rng = createSeededRng(9);
    const before = createSeededRng(9).next();

    respirationSeed(rng, 0);

    expect(rng.next()).toBe(before);
  });

  it("differs from the seed of the same generator for another session seed", () => {
    expect(respirationSeed(createSeededRng(1), 0)).not.toBe(respirationSeed(createSeededRng(2), 0));
  });
});

describe("isBreathing", () => {
  it.each([
    [0, false],
    [0.49, false],
    [0.5, true],
    [1, true],
    [16, true],
    [60, true],
  ])("isBreathing(%s) is %s", (rr, expected) => {
    expect(isBreathing(rr)).toBe(expected);
  });
});

describe("createPatientState respiration", () => {
  it("starts the breath schedule at the start of the patient with the given seed", () => {
    const state = createPatientState({ ...patientStateInit(), atMs: 4_000, respirationSeed: 77 });

    expect(state.respiration).toEqual({
      seed: 77,
      startedAtMs: 4_000,
      breathing: true,
      restarts: 0,
    });
  });

  it("uses the rhythm seed when no respiration seed is given", () => {
    expect(sinusPatient().respiration.seed).toBe(1_234_567_890);
  });

  it("starts without breathing when the respiratory rate is 0", () => {
    const state = createPatientState({
      ...patientStateInit(),
      vitals: { ...normalVitals(), rr: 0 },
    });

    expect(state.respiration.breathing).toBe(false);
  });

  it("snapshots carry the seed and the start of the breath schedule only", () => {
    const state = createPatientState({ ...patientStateInit(), atMs: 4_000, respirationSeed: 77 });

    expect(createSnapshot(state, 9_000).respiration).toEqual({ seed: 77, startedAtMs: 4_000 });
  });
});

describe("updateRespiration", () => {
  it("returns the same state while the patient breathes on", () => {
    const { context, clock } = fixtureContext();
    const state = sinusPatient();

    clock.advanceBy(30_000);

    expect(updateRespiration(state, context)).toBe(state);
  });

  it("keeps seed and start when the rate changes but stays above 0", () => {
    const { context, clock } = fixtureContext();
    clock.advanceBy(5_000);
    const state = updateRespiration(setRespiratoryRate(sinusPatient(), context, 30), context);

    expect(state.respiration).toEqual(sinusPatient().respiration);
  });

  it("keeps seed and start, and seq, through apnoea", () => {
    const { context, clock } = fixtureContext();
    clock.advanceBy(5_000);
    const apnoeic = setRespiratoryRate(sinusPatient(), context, 0);
    const state = updateRespiration(apnoeic, context);

    expect(state.respiration).toEqual({ ...sinusPatient().respiration, breathing: false });
    expect(state.seq).toBe(apnoeic.seq);
    expect(createSnapshot(state, 5_000).respiration).toEqual(
      createSnapshot(sinusPatient(), 5_000).respiration,
    );
  });

  it("does not change the schedule while apnoea lasts", () => {
    const { context, clock } = fixtureContext();
    clock.advanceBy(5_000);
    const state = updateRespiration(setRespiratoryRate(sinusPatient(), context, 0), context);
    clock.advanceBy(60_000);

    expect(updateRespiration(state, context)).toBe(state);
  });

  it("starts a new schedule when breathing starts again after apnoea", () => {
    const { context, clock } = fixtureContext();
    clock.advanceBy(5_000);
    const apnoeic = updateRespiration(setRespiratoryRate(sinusPatient(), context, 0), context);
    clock.advanceBy(20_000);
    const breathing = setRespiratoryRate(apnoeic, context, 14);
    const state = updateRespiration(breathing, context);

    expect(state.respiration).toEqual({
      seed: respirationSeed(context.rng, 1),
      startedAtMs: 25_000,
      breathing: true,
      restarts: 1,
    });
    expect(state.respiration.seed).not.toBe(sinusPatient().respiration.seed);
    expect(state.seq).toBe(breathing.seq + 1);
    expect(createSnapshot(state, 25_000).respiration).toEqual({
      seed: state.respiration.seed,
      startedAtMs: 25_000,
    });
  });

  it("gives each restart its own seed and keeps the schedule between restarts", () => {
    const { context, clock } = fixtureContext();
    let state = sinusPatient();
    const seeds: number[] = [];
    for (let round = 0; round < 3; round += 1) {
      clock.advanceBy(1_000);
      state = updateRespiration(setRespiratoryRate(state, context, 0), context);
      clock.advanceBy(1_000);
      state = updateRespiration(setRespiratoryRate(state, context, 12), context);
      seeds.push(state.respiration.seed);
      clock.advanceBy(10_000);
      expect(updateRespiration(state, context)).toBe(state);
    }

    expect(new Set(seeds).size).toBe(3);
  });

  it("starts the schedule when a trend lifts the displayed rate to 1", () => {
    const { context, clock } = fixtureContext();
    clock.advanceBy(1_000);
    let state = updateRespiration(setRespiratoryRate(sinusPatient(), context, 0), context);
    state = setRespiratoryRate(state, context, 20, 20_000);
    clock.advanceBy(400);
    const early = updateRespiration(state, context);
    expect(early.respiration.breathing).toBe(false);
    clock.advanceBy(100);
    const started = updateRespiration(early, context);

    expect(started.respiration.breathing).toBe(true);
    expect(started.respiration.startedAtMs).toBe(1_500);
    clock.advanceBy(10_000);
    expect(updateRespiration(started, context)).toBe(started);
  });

  it("is unaffected by a change of the rhythm", () => {
    const { context, clock } = fixtureContext();
    clock.advanceBy(3_000);
    const changed = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation"), keepVitals: true },
      context,
    );

    expect(updateRespiration(changed, context).respiration).toEqual(sinusPatient().respiration);
    expect(changed.rhythm.seed).not.toBe(sinusPatient().rhythm.seed);
  });

  it("gives the same schedule for the same state, generator and time", () => {
    const first = fixtureContext(0, 3);
    const second = fixtureContext(0, 3);
    const run = (fixture: ReturnType<typeof fixtureContext>): PatientState => {
      fixture.clock.advanceBy(2_000);
      const apnoeic = updateRespiration(
        setRespiratoryRate(sinusPatient(), fixture.context, 0),
        fixture.context,
      );
      fixture.clock.advanceBy(2_000);
      return updateRespiration(setRespiratoryRate(apnoeic, fixture.context, 10), fixture.context);
    };

    expect(run(first).respiration).toEqual(run(second).respiration);
  });
});
