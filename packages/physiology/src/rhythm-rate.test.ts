import { describe, expect, it } from "vitest";

import { applyCommand } from "./apply-command.js";
import {
  fibrillationDefinition,
  fixtureCatalogue,
  fixtureContext,
  noRateDefinition,
  presetId,
  rhythmId,
  sinusDefinition,
  sinusPatient,
} from "./fixtures.test-support.js";
import {
  MIN_FOLLOWED_RATE_BPM,
  RATE_STEP_MS,
  followedRate,
  followsHeartRate,
  updateRhythmRate,
} from "./rhythm-rate.js";
import { createSnapshot } from "./snapshot.js";

import type { PatientCatalogue, PresetDefinition } from "./catalogue.js";
import type { PatientContext } from "./context.js";
import type { FixtureContext } from "./fixtures.test-support.js";
import type { PatientState } from "./patient-state.js";

const SINUS = rhythmId("sinus");

/** A patient with the heart rate set and the fixture the commands run in. */
interface PatientAt {
  readonly state: PatientState;
  readonly fixture: FixtureContext;
}

function setHeartRate(
  state: PatientState,
  fixture: FixtureContext,
  hr: number,
  transitionMs: number,
): PatientState {
  return applyCommand(state, { type: "setVitals", vitals: { hr }, transitionMs }, fixture.context);
}

function hrAt(state: PatientState, atMs: number): number | null {
  return createSnapshot(state, atMs).vitals.hr;
}

describe("SR-10 setVitals moves the rhythm rate with the heart rate", () => {
  it("SR-10 gives the rhythm the new heart rate at once for a transition of 0", () => {
    const fixture = fixtureContext(5000);
    const before = sinusPatient();

    const next = setHeartRate(before, fixture, 120, 0);

    expect(next.rhythm.rateBpm).toBe(120);
    expect(next.rhythm.shockAdvisory.rateBpm).toBe(120);
    expect(next.rhythm.id).toBe(before.rhythm.id);
    expect(next.rhythm.seed).toBe(before.rhythm.seed);
    expect(next.rhythm.amplitudeMv).toBe(before.rhythm.amplitudeMv);
    expect(next.rateFollow).toBeNull();
    expect(hrAt(next, 5000)).toBe(120);
  });

  it("SR-10 starts the new beat grid on the last beat of the old grid", () => {
    const fixture = fixtureContext(5000);
    const before = sinusPatient();

    const next = setHeartRate(before, fixture, 120, 0);

    // 80 bpm is 750 ms per beat: the last beat at or before 5000 ms is the one at 4500 ms.
    expect(before.rhythm.startedAtMs).toBe(0);
    expect(next.rhythm.startedAtMs).toBe(4500);
  });

  it("SR-10 keeps the beat grid when the rate is already the heart rate", () => {
    const before = sinusPatient();

    const next = setHeartRate(before, fixtureContext(5000), 80, 0);

    expect(next.rhythm).toBe(before.rhythm);
  });

  it("RP-06 gives the rhythm the heart rate outside the rate range of the rhythm", () => {
    const fixture = fixtureContext(1000);

    const high = setHeartRate(sinusPatient(), fixture, 250, 0);
    const low = setHeartRate(sinusPatient(), fixture, 10, 0);
    const above = setHeartRate(sinusPatient(), fixture, 125, 0);

    // The fixture rhythm has the range 40 to 180.
    expect(high.rhythm.rateBpm).toBe(250);
    expect(high.rhythm.shockAdvisory.rateBpm).toBe(250);
    expect(hrAt(high, 1000)).toBe(250);
    expect(low.rhythm.rateBpm).toBe(10);
    expect(hrAt(low, 1000)).toBe(10);
    expect(above.rhythm.rateBpm).toBe(125);
  });

  it("RP-06 rounds the heart rate to whole bpm and holds it inside the bounds 1 to 300", () => {
    const fixture = fixtureContext(1000);
    const rateAfter = (hr: number): number | null =>
      setHeartRate(sinusPatient(), fixture, hr, 0).rhythm.rateBpm;

    expect(rateAfter(124.6)).toBe(125);
    expect(rateAfter(0)).toBe(MIN_FOLLOWED_RATE_BPM);
    expect(rateAfter(1)).toBe(1);
    expect(rateAfter(299)).toBe(299);
    expect(rateAfter(300)).toBe(300);
  });

  it("SR-10 leaves the rhythm alone when the vitals do not change the heart rate", () => {
    const before = sinusPatient();

    const next = applyCommand(
      before,
      { type: "setVitals", vitals: { spo2: 90 }, transitionMs: 0 },
      fixtureContext(5000).context,
    );

    expect(next.rhythm).toBe(before.rhythm);
  });

  it("SR-10 leaves a rhythm that is not perfusing alone", () => {
    const fixture = fixtureContext(1000);
    const fibrillating = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
      fixture.context,
    );

    const next = setHeartRate(fibrillating, fixture, 120, 0);

    expect(next.rhythm).toBe(fibrillating.rhythm);
    expect(next.rateFollow).toBeNull();
  });

  it("SR-10 leaves a perfusing rhythm without a rate range alone", () => {
    const fixture = fixtureContext(1000);
    const noRate = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("no-rate") },
      fixture.context,
    );

    const next = setHeartRate(noRate, fixture, 120, 5000);

    expect(next.rhythm).toBe(noRate.rhythm);
    expect(next.rateFollow).toBeNull();
  });
});

describe("SR-10 a rhythm rate that follows the heart rate over a transition", () => {
  it("SR-10 does not change the rhythm when the command arrives", () => {
    const before = sinusPatient();

    const next = setHeartRate(before, fixtureContext(0), 120, 40_000);

    expect(next.rhythm).toBe(before.rhythm);
    expect(next.rateFollow).not.toBeNull();
  });

  it("SR-10 steps the rate in whole bpm at most once per step", () => {
    const fixture = fixtureContext(0);
    const moving = setHeartRate(sinusPatient(), fixture, 120, 40_000);

    fixture.clock.advanceTo(RATE_STEP_MS - 1);
    const early = updateRhythmRate(moving, fixture.context);
    fixture.clock.advanceTo(RATE_STEP_MS);
    const first = updateRhythmRate(moving, fixture.context);
    fixture.clock.advanceTo(10_000);
    const middle = updateRhythmRate(first, fixture.context);

    expect(early).toBe(moving);
    expect(first.rhythm.rateBpm).toBe(81);
    expect(first.seq).toBe(moving.seq + 1);
    expect(middle.rhythm.rateBpm).toBe(90);
    expect(hrAt(middle, 10_000)).toBe(90);
  });

  it("SR-10 ends on the heart rate and stops following", () => {
    const fixture = fixtureContext(0);
    const moving = setHeartRate(sinusPatient(), fixture, 120, 40_000);

    fixture.clock.advanceTo(40_000);
    const done = updateRhythmRate(moving, fixture.context);

    expect(done.rhythm.rateBpm).toBe(120);
    expect(hrAt(done, 40_000)).toBe(120);
    expect(done.rateFollow).toBeNull();
    expect(updateRhythmRate(done, fixture.context)).toBe(done);
  });

  it("RP-06 moves the rate past the rate range up to the heart rate", () => {
    const fixture = fixtureContext(0);
    const moving = setHeartRate(sinusPatient(), fixture, 250, 10_000);

    fixture.clock.advanceTo(10_000);
    const done = updateRhythmRate(moving, fixture.context);

    expect(done.rhythm.rateBpm).toBe(250);
    expect(hrAt(done, 10_000)).toBe(250);
    expect(done.rateFollow).toBeNull();
  });

  it("SR-10 keeps every step on the beat grid of the rhythm before it", () => {
    const fixture = fixtureContext(0);
    let state = setHeartRate(sinusPatient(), fixture, 120, 40_000);

    for (let atMs = RATE_STEP_MS; atMs <= 10_000; atMs += RATE_STEP_MS) {
      fixture.clock.advanceTo(atMs);
      const before = state.rhythm;
      state = updateRhythmRate(state, fixture.context);
      const periodMs = 60_000 / (before.rateBpm ?? 1);
      const beatsSinceStart = (state.rhythm.startedAtMs - before.startedAtMs) / periodMs;

      expect(Math.abs(beatsSinceStart - Math.round(beatsSinceStart)) * periodMs).toBeLessThan(1);
      expect(state.rhythm.startedAtMs).toBeLessThanOrEqual(atMs);
      expect(atMs - state.rhythm.startedAtMs).toBeLessThanOrEqual(periodMs);
    }
  });

  it("SR-10 starts a new change from the rate the rhythm has now", () => {
    const fixture = fixtureContext(0);
    const first = setHeartRate(sinusPatient(), fixture, 120, 40_000);
    fixture.clock.advanceTo(20_000);

    const second = setHeartRate(first, fixture, 60, 0);

    expect(second.rhythm.rateBpm).toBe(60);
    expect(second.rateFollow).toBeNull();
    const retargeted = setHeartRate(first, fixture, 60, 10_000);
    expect(retargeted.rateFollow?.target.from).toBe(100);
    expect(retargeted.rateFollow?.target.to).toBe(60);
  });

  it("SR-10 drops a moving rate when the rhythm changes", () => {
    const fixture = fixtureContext(0);
    const moving = setHeartRate(sinusPatient(), fixture, 120, 40_000);

    const next = applyCommand(
      moving,
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
      fixture.context,
    );

    expect(next.rateFollow).toBeNull();
  });

  it("SR-10 changes nothing for a state whose rate is not moving", () => {
    const state = sinusPatient();

    expect(updateRhythmRate(state, fixtureContext(5000).context)).toBe(state);
  });
});

describe("SR-10 preset steps move the rhythm rate with the heart rate", () => {
  const worsening: PresetDefinition = {
    id: presetId("test-worsening"),
    vitals: {},
    vitalSteps: { hr: 5 },
  };
  const fixture = fixtureContext(0);
  const base: PatientCatalogue = fixtureCatalogue();
  const catalogue: PatientCatalogue = {
    rhythm: (id) => base.rhythm(id),
    preset: (id) => (id === worsening.id ? worsening : base.preset(id)),
  };
  const context: PatientContext = { ...fixture.context, catalogue };

  it("SR-10 moves the rate by the step", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: worsening.id, transitionMs: 0 },
      context,
    );

    expect(next.rhythm.rateBpm).toBe(85);
    expect(hrAt(next, 0)).toBe(85);
  });

  it("SR-10 moves the rate over the transition of the preset", () => {
    const moving = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: worsening.id, transitionMs: 10_000 },
      context,
    );

    fixture.clock.advanceTo(10_000);
    const done = updateRhythmRate(moving, context);

    expect(moving.rhythm.rateBpm).toBe(80);
    expect(done.rhythm.rateBpm).toBe(85);
  });

  it("SR-10 keeps the rate of the rhythm when a preset only states vitals", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      fixtureContext().context,
    );

    expect(next.rhythm.rateBpm).toBe(80);
    expect(hrAt(next, 0)).toBe(100);
  });
});

describe("SR-10 setRhythm that keeps the vitals", () => {
  function patientAt(hr: number): PatientAt {
    const fixture = fixtureContext(1000);
    return { state: setHeartRate(sinusPatient(), fixture, hr, 0), fixture };
  }

  it("SR-10 takes the current heart rate as the rhythm rate", () => {
    const { state, fixture } = patientAt(120);

    const next = applyCommand(
      state,
      { type: "setRhythm", rhythmId: SINUS, keepVitals: true },
      fixture.context,
    );

    expect(next.rhythm.rateBpm).toBe(120);
    expect(next.rhythm.startedAtMs).toBe(1000);
    expect(hrAt(next, 1000)).toBe(120);
  });

  it("RP-06 gives the kept heart rate to the rhythm outside the rate range, and the heart rate stays", () => {
    const fixture = fixtureContext(1000);
    const fast = setHeartRate(sinusPatient(), fixture, 250, 0);
    const stopped = setHeartRate(sinusPatient(), fixture, 0, 0);

    const high = applyCommand(
      fast,
      { type: "setRhythm", rhythmId: SINUS, keepVitals: true },
      fixture.context,
    );
    const low = applyCommand(
      stopped,
      { type: "setRhythm", rhythmId: SINUS, keepVitals: true },
      fixture.context,
    );

    expect(high.rhythm.rateBpm).toBe(250);
    expect(hrAt(high, 1000)).toBe(250);
    expect(low.rhythm.rateBpm).toBe(MIN_FOLLOWED_RATE_BPM);
    expect(hrAt(low, 1000)).toBe(MIN_FOLLOWED_RATE_BPM);
  });

  it("SR-10 takes the heart rate the patient has now when it is still moving", () => {
    const fixture = fixtureContext(0);
    const moving = setHeartRate(sinusPatient(), fixture, 120, 40_000);
    fixture.clock.advanceTo(20_000);

    const next = applyCommand(
      moving,
      { type: "setRhythm", rhythmId: SINUS, keepVitals: true },
      fixture.context,
    );

    expect(next.rhythm.rateBpm).toBe(100);
    expect(hrAt(next, 20_000)).toBe(100);
    expect(hrAt(next, 60_000)).toBe(100);
  });

  it("SR-10 uses the commanded rate and the heart rate follows it", () => {
    const { state, fixture } = patientAt(120);

    const next = applyCommand(
      state,
      { type: "setRhythm", rhythmId: SINUS, rateBpm: 65, keepVitals: true },
      fixture.context,
    );

    expect(next.rhythm.rateBpm).toBe(65);
    expect(hrAt(next, 1000)).toBe(65);
  });

  it("SR-10 keeps every other vital", () => {
    const { state, fixture } = patientAt(120);

    const next = applyCommand(
      state,
      { type: "setRhythm", rhythmId: SINUS, rateBpm: 65, keepVitals: true },
      fixture.context,
    );

    expect({ ...createSnapshot(next, 1000).vitals, hr: 0 }).toEqual({
      ...createSnapshot(state, 1000).vitals,
      hr: 0,
    });
  });

  it("SR-10 keeps today's behaviour when keepVitals is false or absent", () => {
    const { state, fixture } = patientAt(120);

    const absent = applyCommand(state, { type: "setRhythm", rhythmId: SINUS }, fixture.context);
    const off = applyCommand(
      state,
      { type: "setRhythm", rhythmId: SINUS, keepVitals: false },
      fixture.context,
    );

    expect(absent.rhythm.rateBpm).toBe(80);
    expect(hrAt(absent, 1000)).toBe(80);
    expect(off.rhythm.rateBpm).toBe(80);
    expect(hrAt(off, 1000)).toBe(80);
  });

  it("SR-10 keeps today's behaviour for a rhythm that is not perfusing", () => {
    const { state, fixture } = patientAt(120);

    const next = applyCommand(
      state,
      {
        type: "setRhythm",
        rhythmId: rhythmId("ventricular-fibrillation"),
        keepVitals: true,
      },
      fixture.context,
    );

    expect(next.rhythm.rateBpm).toBe(300);
    expect(hrAt(next, 1000)).toBe(120);
  });
});

describe("RP-06 followsHeartRate and followedRate", () => {
  it("RP-06 follows the heart rate only for a perfusing rhythm with a rate range", () => {
    expect(followsHeartRate(sinusDefinition())).toBe(true);
    expect(followsHeartRate(fibrillationDefinition())).toBe(false);
    expect(followsHeartRate(noRateDefinition())).toBe(false);
    expect(followsHeartRate(undefined)).toBe(false);
  });

  it("RP-06 followedRate rounds and holds the rate between 1 and the protocol maximum", () => {
    expect(followedRate(0.4)).toBe(1);
    expect(followedRate(1.4)).toBe(1);
    expect(followedRate(99.5)).toBe(100);
    expect(followedRate(300)).toBe(300);
    expect(followedRate(301)).toBe(300);
  });
});
