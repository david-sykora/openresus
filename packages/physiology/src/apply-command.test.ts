import { describe, expect, it } from "vitest";

import { createFakeClock, createSeededRng } from "@openresus/kernel";
import { DeviceActionSchema, MAX_TRANSITION_MS } from "@openresus/protocol";
import type { PartialNumericVitals } from "@openresus/protocol";

import { applyCommand } from "./apply-command.js";
import { applyDeviceAction } from "./apply-device-action.js";
import {
  deepFreeze,
  fixtureContext,
  presetId,
  rhythmId,
  sinusDefinition,
  sinusPatient,
} from "./fixtures.test-support.js";
import { hemodynamicsPresetId } from "./hemodynamics.js";
import { PhysiologyError } from "./physiology-error.js";
import { createSnapshot } from "./snapshot.js";
import { NUMERIC_VITAL_KEYS, mapVitals, zipVitals } from "./vital-values.js";

import type { PatientCommand } from "./apply-command.js";
import type { PatientContext } from "./context.js";
import type { PatientState } from "./patient-state.js";
import type { NumericVitalKey } from "./vital-values.js";

const MAX_SEED = 2 ** 32 - 1;

function codeOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test only needs the code of the project error; anything else is a failure.
    return error instanceof PhysiologyError ? error.code : String(error);
  }
  return undefined;
}

function vitalsAt(state: PatientState, atMs: number): ReturnType<typeof createSnapshot>["vitals"] {
  return createSnapshot(state, atMs).vitals;
}

describe("applyCommand (all commands)", () => {
  const commands: readonly PatientCommand[] = [
    { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
    { type: "setVitals", vitals: { hr: 60 }, transitionMs: 1_000 },
    { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
    { type: "setAttachment", attachment: "pads", value: false },
    { type: "setFlags", flags: { motion: true } },
    { type: "setPacingResponse", mechanicalCapture: false },
    { type: "setEcgPathology", preset: "stemiInferiorRca", stMm: 2, stage: "acute" },
    { type: "setHemodynamics", value: "unstable", transitionMs: 1_000 },
  ];

  it.each(commands)("increments seq for $type", (command) => {
    const state = { ...sinusPatient(), seq: 7 };

    expect(applyCommand(state, command, fixtureContext().context).seq).toBe(8);
  });

  it.each(commands)("does not change the state or the command for $type", (command) => {
    const state = deepFreeze(sinusPatient());
    const frozen = deepFreeze(structuredClone(command));

    expect(() => applyCommand(state, frozen, fixtureContext().context)).not.toThrow();
  });

  it("rejects a clock that is not at a session time and leaves seq alone", () => {
    const context: PatientContext = { ...fixtureContext().context, clock: createFakeClock(-1) };
    const state = sinusPatient();

    expect(
      codeOf(() =>
        applyCommand(state, { type: "setAttachment", attachment: "pads", value: false }, context),
      ),
    ).toBe("INVALID_TIME");
    expect(state.seq).toBe(0);
  });
});

describe("applyCommand setRhythm", () => {
  it("starts the rhythm of the catalogue now", () => {
    const { context, clock } = fixtureContext();
    clock.advanceTo(9_500.7);

    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
      context,
    );

    expect(next.rhythm).toMatchObject({
      id: "ventricular-fibrillation",
      category: "nonPerfusing",
      rateBpm: 300,
      amplitudeMv: 0.5,
      startedAtMs: 9_500,
    });
    expect(next.rhythm.shockAdvisory.pulseless).toBe(true);
    expect(next.rhythm.generator.id).toBe("fibrillation");
  });

  it("takes the seed from the rhythm fork of the generator, as an unsigned 32-bit integer", () => {
    const { context } = fixtureContext(0, 7);
    const expected = createSeededRng(7).fork("rhythm").fork("1").int(0, MAX_SEED);

    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("sinus") },
      context,
    );

    expect(next.rhythm.seed).toBe(expected);
    expect(Number.isInteger(next.rhythm.seed)).toBe(true);
    expect(next.rhythm.seed).toBeGreaterThanOrEqual(0);
    expect(next.rhythm.seed).toBeLessThanOrEqual(MAX_SEED);
  });

  it("gives the same seed for the same state and generator", () => {
    const command: PatientCommand = { type: "setRhythm", rhythmId: rhythmId("sinus") };

    const first = applyCommand(sinusPatient(), command, fixtureContext(0, 7).context);
    const second = applyCommand(sinusPatient(), command, fixtureContext(0, 7).context);

    expect(second.rhythm).toEqual(first.rhythm);
  });

  it("gives another seed for another generator seed and for the next command", () => {
    const command: PatientCommand = { type: "setRhythm", rhythmId: rhythmId("sinus") };
    const { context } = fixtureContext(0, 7);

    const first = applyCommand(sinusPatient(), command, context);
    const second = applyCommand(first, command, context);
    const other = applyCommand(sinusPatient(), command, fixtureContext(0, 8).context);

    expect(second.rhythm.seed).not.toBe(first.rhythm.seed);
    expect(other.rhythm.seed).not.toBe(first.rhythm.seed);
  });

  it("does not advance the generator of the context", () => {
    const { context } = fixtureContext(0, 7);

    applyCommand(sinusPatient(), { type: "setRhythm", rhythmId: rhythmId("sinus") }, context);

    expect(context.rng.next()).toBe(createSeededRng(7).next());
  });

  it("applies the default vitals of the rhythm at once, with hr following the rate", () => {
    const { context } = fixtureContext();
    const next = applyCommand(
      { ...sinusPatient(), vitals: sinusPatient().vitals },
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
      context,
    );
    const vitals = vitalsAt(next, 0);

    expect(next.vitals.systolic.durationMs).toBe(0);
    expect(vitals.hr).toBe(0);
    expect(vitals.systolic).toBeNull();
    expect(vitals.etco2).toBe(0);
    expect(vitals.rr).toBe(0);
  });

  it("sets the heart rate of a perfusing rhythm to the commanded rate", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("sinus"), rateBpm: 130, amplitudeMv: 2 },
      fixtureContext().context,
    );

    expect(next.rhythm.rateBpm).toBe(130);
    expect(next.rhythm.amplitudeMv).toBe(2);
    expect(vitalsAt(next, 0).hr).toBe(130);
  });

  it("makes the snapshot descriptor follow the commanded rate and amplitude", () => {
    const next = applyCommand(
      sinusPatient(),
      {
        type: "setRhythm",
        rhythmId: rhythmId("ventricular-fibrillation"),
        rateBpm: 220,
        amplitudeMv: 0.1,
      },
      fixtureContext().context,
    );
    const descriptor = createSnapshot(next, 0).rhythm.shockAdvisory;

    expect(descriptor.rateBpm).toBe(220);
    expect(descriptor.peakToPeakMv).toBeCloseTo(0.1);
    expect(descriptor.pulseless).toBe(true);
  });

  it("leaves the descriptor of a preset's rhythm as in the catalogue", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      fixtureContext().context,
    );

    expect(next.rhythm.shockAdvisory).toEqual(sinusDefinition().shockAdvisory);
  });

  it("accepts the rate boundaries 0 and 300", () => {
    for (const rateBpm of [0, 300]) {
      const next = applyCommand(
        sinusPatient(),
        { type: "setRhythm", rhythmId: rhythmId("sinus"), rateBpm },
        fixtureContext().context,
      );

      expect(next.rhythm.rateBpm).toBe(rateBpm);
      expect(vitalsAt(next, 0).hr).toBe(rateBpm);
    }
  });

  it("takes hr of a non-perfusing rhythm from its default vitals", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("asystole") },
      fixtureContext().context,
    );

    expect(next.rhythm.rateBpm).toBeNull();
    expect(vitalsAt(next, 0).hr).toBe(12);
  });

  it("keeps the vitals when the command says keepVitals", () => {
    const state = sinusPatient();
    const next = applyCommand(
      state,
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation"), keepVitals: true },
      fixtureContext().context,
    );

    expect(next.vitals).toEqual(state.vitals);
    expect(next.rhythm.id).toBe("ventricular-fibrillation");
  });

  it("applies the default vitals when keepVitals is false", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation"), keepVitals: false },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0).hr).toBe(0);
  });

  it("starts the default vitals from the value a running trend has reached", () => {
    const { context, clock } = fixtureContext();
    const trending = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { spo2: 78 }, transitionMs: 10_000 },
      context,
    );
    clock.advanceTo(5_000);

    const next = applyCommand(
      trending,
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
      context,
    );

    expect(next.vitals.spo2.from).toBe(88);
    expect(next.vitals.spo2.to).toBe(0);
  });

  it("rejects an unknown rhythm with UNKNOWN_RHYTHM", () => {
    const state = sinusPatient();

    expect(
      codeOf(() =>
        applyCommand(
          state,
          { type: "setRhythm", rhythmId: rhythmId("not-in-catalogue") },
          fixtureContext().context,
        ),
      ),
    ).toBe("UNKNOWN_RHYTHM");
    expect(state.seq).toBe(0);
  });
});

describe("applyCommand setVitals", () => {
  it("moves a vital from its current value to the new one over the transition time", () => {
    const { context } = fixtureContext();
    const next = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { hr: 120 }, transitionMs: 4_000 },
      context,
    );

    expect(vitalsAt(next, 0).hr).toBe(80);
    expect(vitalsAt(next, 2_000).hr).toBe(100);
    expect(vitalsAt(next, 4_000).hr).toBe(120);
    expect(vitalsAt(next, 9_000).hr).toBe(120);
  });

  it("changes the vital at once when the transition time is 0", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { hr: 0 }, transitionMs: 0 },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0).hr).toBe(0);
  });

  it("accepts the longest transition time", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { rr: 0 }, transitionMs: MAX_TRANSITION_MS },
      fixtureContext().context,
    );

    expect(vitalsAt(next, MAX_TRANSITION_MS / 2).rr).toBe(8);
    expect(vitalsAt(next, MAX_TRANSITION_MS).rr).toBe(0);
  });

  it("leaves the vitals that the command does not name", () => {
    const state = sinusPatient();
    const next = applyCommand(
      state,
      { type: "setVitals", vitals: { hr: 60 }, transitionMs: 1_000 },
      fixtureContext().context,
    );

    expect(next.vitals.spo2).toBe(state.vitals.spo2);
    expect(next.vitals.hr).not.toBe(state.vitals.hr);
  });

  it("changes nothing but seq for an empty set of vitals", () => {
    const state = sinusPatient();
    const next = applyCommand(
      state,
      { type: "setVitals", vitals: {}, transitionMs: 1_000 },
      fixtureContext().context,
    );

    expect(next).toEqual({ ...state, seq: 1 });
  });

  it("derives the mean pressure from a new systolic and diastolic pressure", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { systolic: 90, diastolic: 60 }, transitionMs: 4_000 },
      fixtureContext().context,
    );

    expect(next.vitals.mean.to).toBe(70);
    expect(vitalsAt(next, 2_000).mean).toBe(82);
    expect(vitalsAt(next, 4_000).mean).toBe(70);
  });

  it("lets an explicit mean win and keeps the mean when only one pressure is set", () => {
    const { context } = fixtureContext();
    const explicit = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { systolic: 90, diastolic: 60, mean: 75 }, transitionMs: 0 },
      context,
    );
    const single = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { systolic: 90 }, transitionMs: 0 },
      context,
    );

    expect(explicit.vitals.mean.to).toBe(75);
    expect(single.vitals.mean).toEqual(sinusPatient().vitals.mean);
  });

  it("derives the mean of a preset that gives both pressures", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0).mean).toBe(70);
  });

  it("derives the mean of the default vitals of a rhythm that give both pressures", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("asystole") },
      fixtureContext().context,
    );

    expect(next.vitals.mean.to).toBe(0);
  });

  it("sets 0 as a value, not as absent", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { spo2: 0 }, transitionMs: 0 },
      fixtureContext().context,
    );

    expect(next.vitals.spo2.to).toBe(0);
  });

  it.each(NUMERIC_VITAL_KEYS)(
    "can set %s without changing the other vitals",
    (key: NumericVitalKey) => {
      const state = sinusPatient();
      const vitals: PartialNumericVitals = Object.fromEntries([[key, 22]]);
      const next = applyCommand(
        state,
        { type: "setVitals", vitals, transitionMs: 0 },
        fixtureContext().context,
      );

      const changed = zipVitals(next.vitals, state.vitals, (after, before) => after !== before);
      const expectedChanged = mapVitals(state.vitals, (_target, name) => name === key);
      const reachesValue = mapVitals(
        next.vitals,
        (target, name) => name !== key || target.to === 22,
      );

      expect(changed).toEqual(expectedChanged);
      expect(Object.values(reachesValue).every(Boolean)).toBe(true);
    },
  );

  it("does not let a new change make a running trend jump", () => {
    const { context, clock } = fixtureContext();
    const first = applyCommand(
      sinusPatient(),
      { type: "setVitals", vitals: { hr: 120 }, transitionMs: 4_000 },
      context,
    );
    clock.advanceTo(1_000);

    const second = applyCommand(
      first,
      { type: "setVitals", vitals: { hr: 40 }, transitionMs: 2_000 },
      context,
    );

    expect(vitalsAt(second, 1_000).hr).toBe(vitalsAt(first, 1_000).hr);
    expect(vitalsAt(second, 3_000).hr).toBe(40);
  });
});

describe("applyCommand applyPreset", () => {
  it("switches the rhythm, keeps the vitals and moves them to the preset values", () => {
    const { context } = fixtureContext();
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 10_000 },
      context,
    );

    expect(next.rhythm.id).toBe("sinus");
    expect(vitalsAt(next, 0).hr).toBe(80);
    expect(vitalsAt(next, 5_000).hr).toBe(90);
    expect(vitalsAt(next, 10_000)).toMatchObject({ hr: 100, spo2: 92, systolic: 90, rr: 20 });
  });

  it("applies a preset at once with a transition time of 0", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0).hr).toBe(100);
  });

  it("gets a new seed and start time from the rhythm change of a preset", () => {
    const { context, clock } = fixtureContext();
    clock.advanceTo(3_000);

    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      context,
    );

    expect(next.rhythm.startedAtMs).toBe(3_000);
    expect(next.rhythm.seed).toBe(createSeededRng(7).fork("rhythm").fork("1").int(0, MAX_SEED));
  });

  it("keeps the rhythm of a preset without one, sets its flags and uses its easing", () => {
    const state = sinusPatient();
    const next = applyCommand(
      state,
      { type: "applyPreset", presetId: presetId("slowing"), transitionMs: 4_000 },
      fixtureContext().context,
    );

    expect(next.rhythm).toBe(state.rhythm);
    expect(next.flags).toMatchObject({ cprInProgress: true, motion: true, ecgNoise: false });
    expect(vitalsAt(next, 2_000).hr).toBe(60);
    expect(vitalsAt(next, 1_000).hr).toBe(74);
    expect(vitalsAt(next, 4_000).hr).toBe(40);
  });

  it("rejects an unknown preset with UNKNOWN_PRESET", () => {
    expect(
      codeOf(() =>
        applyCommand(
          sinusPatient(),
          { type: "applyPreset", presetId: presetId("missing"), transitionMs: 0 },
          fixtureContext().context,
        ),
      ),
    ).toBe("UNKNOWN_PRESET");
  });

  it("rejects a preset whose rhythm is not in the catalogue with UNKNOWN_RHYTHM", () => {
    expect(
      codeOf(() =>
        applyCommand(
          sinusPatient(),
          { type: "applyPreset", presetId: presetId("broken"), transitionMs: 0 },
          fixtureContext().context,
        ),
      ),
    ).toBe("UNKNOWN_RHYTHM");
  });
});

describe("applyCommand applyPreset with vitalsOnly", () => {
  const vitalsOnlyRosc: PatientCommand = {
    type: "applyPreset",
    presetId: presetId("rosc"),
    transitionMs: 10_000,
    vitalsOnly: true,
  };

  it("US-01 moves the vitals without the heart rate over the transition and keeps the rhythm", () => {
    const state = sinusPatient();
    const next = applyCommand(state, vitalsOnlyRosc, fixtureContext().context);

    expect(next.rhythm).toBe(state.rhythm);
    expect(vitalsAt(next, 0)).toMatchObject({ hr: 80, spo2: 98, systolic: 120, rr: 16 });
    expect(vitalsAt(next, 5_000)).toMatchObject({ hr: 80, spo2: 95, systolic: 105 });
    expect(vitalsAt(next, 10_000)).toMatchObject({
      hr: 80,
      spo2: 92,
      systolic: 90,
      diastolic: 60,
      etco2: 35,
      rr: 20,
    });
  });

  it("US-01 keeps the rate of the rhythm and moves nothing at once with a transition", () => {
    const state = sinusPatient();
    const next = applyCommand(state, vitalsOnlyRosc, fixtureContext().context);

    expect(next.rhythm.rateBpm).toBe(state.rhythm.rateBpm);
    expect(next.rateFollow).toBeNull();
  });

  it("US-01 applies the vitals at once with a transition time of 0", () => {
    const next = applyCommand(
      sinusPatient(),
      { ...vitalsOnlyRosc, transitionMs: 0 },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0)).toMatchObject({ hr: 80, spo2: 92, systolic: 90 });
  });

  it("US-01 does not set the flags of the preset", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0, vitalsOnly: true },
      fixtureContext().context,
    );

    expect(next.flags).toEqual(sinusPatient().flags);
  });

  it("US-01 keeps a rhythm that the preset would change", () => {
    const state = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
      fixtureContext().context,
    );
    const next = applyCommand(state, vitalsOnlyRosc, fixtureContext().context);

    expect(next.rhythm.id).toBe("ventricular-fibrillation");
  });

  it.each(["slowing", "broken"])(
    "US-01 rejects the preset %s without vitals besides the heart rate with PRESET_WITHOUT_VITALS",
    (key) => {
      expect(
        codeOf(() =>
          applyCommand(
            sinusPatient(),
            { type: "applyPreset", presetId: presetId(key), transitionMs: 0, vitalsOnly: true },
            fixtureContext().context,
          ),
        ),
      ).toBe("PRESET_WITHOUT_VITALS");
    },
  );

  it("US-01 treats vitalsOnly false like an ordinary preset", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0, vitalsOnly: false },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0).hr).toBe(100);
  });
});

describe("applyCommand setFlags forceMeasurable", () => {
  it("VO-01 sets and clears forceMeasurable and leaves the other flags", () => {
    const { context } = fixtureContext();
    const on = applyCommand(
      sinusPatient(),
      { type: "setFlags", flags: { forceMeasurable: true } },
      context,
    );
    const off = applyCommand(on, { type: "setFlags", flags: { motion: true } }, context);
    const cleared = applyCommand(
      off,
      { type: "setFlags", flags: { forceMeasurable: false } },
      context,
    );

    expect(sinusPatient().flags.forceMeasurable).toBe(false);
    expect(on.flags.forceMeasurable).toBe(true);
    expect(off.flags).toMatchObject({ forceMeasurable: true, motion: true });
    expect(cleared.flags.forceMeasurable).toBe(false);
  });
});

describe("applyCommand setAttachment and setFlags", () => {
  it.each(["pads", "spo2Probe", "nibpCuff", "co2Line", "tempProbe"] as const)(
    "switches %s on and off and nothing else",
    (attachment) => {
      const { context } = fixtureContext();
      const state = sinusPatient();

      for (const value of [true, false]) {
        const next = applyCommand(state, { type: "setAttachment", attachment, value }, context);

        expect(next.attachments).toEqual({
          ...state.attachments,
          ...Object.fromEntries([[attachment, value]]),
        });
      }
    },
  );

  it("replaces the ECG leads with a copy of the command's value", () => {
    const off = ["V1", "V2"] as const;
    const next = applyCommand(
      sinusPatient(),
      {
        type: "setAttachment",
        attachment: "ecgLeads",
        value: { set: "twelveLead", off: [...off] },
      },
      fixtureContext().context,
    );

    expect(next.attachments.ecgLeads).toEqual({ set: "twelveLead", off: ["V1", "V2"] });
  });

  it("sets only the flags named in the command", () => {
    const state = sinusPatient();
    const next = applyCommand(
      state,
      { type: "setFlags", flags: { cprInProgress: true } },
      fixtureContext().context,
    );

    expect(next.flags).toEqual({ ...state.flags, cprInProgress: true });
  });

  it("clears a flag with false and ignores an empty set", () => {
    const { context } = fixtureContext();
    const on = applyCommand(
      sinusPatient(),
      { type: "setFlags", flags: { motion: true, ecgNoise: true } },
      context,
    );
    const off = applyCommand(on, { type: "setFlags", flags: { motion: false } }, context);
    const same = applyCommand(off, { type: "setFlags", flags: {} }, context);

    expect(off.flags).toMatchObject({ motion: false, ecgNoise: true });
    expect(same.flags).toEqual(off.flags);
  });

  it("turns CPR into an EtCO2 of 10 + 10 * quality in the snapshot", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setFlags", flags: { cprInProgress: true } },
      fixtureContext().context,
    );

    expect(vitalsAt(next, 0).etco2).toBe(15);
  });
});

describe("applyCommand setPacingResponse (PM-06)", () => {
  const PACED = { systolic: 80, diastolic: 40, spo2: 90 };

  function apply(state: PatientState, command: PatientCommand): PatientState {
    return applyCommand(state, command, fixtureContext().context);
  }

  function capturing(state: PatientState): PatientState {
    return applyDeviceAction(
      state,
      DeviceActionSchema.parse({
        type: "pacingChanged",
        on: true,
        rateBpm: 100,
        currentMa: 80,
        mode: "demand",
        paused: false,
        at: 0,
      }),
      fixtureContext().context,
    );
  }

  it("PM-06 replaces the given threshold and keeps the other fields", () => {
    const next = apply(sinusPatient(), { type: "setPacingResponse", captureThresholdMa: 120 });

    expect(next.pacingResponse).toEqual({
      captureThresholdMa: 120,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    });
  });

  it("PM-06 replaces mechanicalCapture alone", () => {
    const next = apply(sinusPatient(), { type: "setPacingResponse", mechanicalCapture: false });

    expect(next.pacingResponse).toEqual({
      ...sinusPatient().pacingResponse,
      mechanicalCapture: false,
    });
  });

  it("PM-06 replaces the paced vitals as a whole", () => {
    const next = apply(sinusPatient(), { type: "setPacingResponse", pacedVitals: PACED });

    expect(next.pacingResponse).toEqual({ ...sinusPatient().pacingResponse, pacedVitals: PACED });
  });

  it("PM-06 replaces all three fields at once", () => {
    const next = apply(sinusPatient(), {
      type: "setPacingResponse",
      captureThresholdMa: 0,
      mechanicalCapture: false,
      pacedVitals: PACED,
    });

    expect(next.pacingResponse).toEqual({
      captureThresholdMa: 0,
      mechanicalCapture: false,
      pacedVitals: PACED,
    });
  });

  it("PM-06 changes nothing but the pacing response and seq, and starts no trend", () => {
    const before = { ...sinusPatient(), seq: 4 };
    const next = apply(before, { type: "setPacingResponse", pacedVitals: PACED });

    expect({ ...next, pacingResponse: before.pacingResponse, seq: before.seq }).toEqual(before);
    expect(next.seq).toBe(5);
    expect(next.vitals).toBe(before.vitals);
  });

  it("PM-06 does not change the state it is given", () => {
    const state = deepFreeze(sinusPatient());

    expect(() =>
      apply(state, { type: "setPacingResponse", pacedVitals: { ...PACED } }),
    ).not.toThrow();
  });

  it("PM-03 follows a change of mechanicalCapture in the next snapshot", () => {
    const paced = capturing(sinusPatient());
    const without = apply(paced, { type: "setPacingResponse", mechanicalCapture: false });
    const again = apply(without, { type: "setPacingResponse", mechanicalCapture: true });

    expect(createSnapshot(paced, 0).flags.pulsePresent).toBe(true);
    expect(createSnapshot(without, 0).flags.pulsePresent).toBe(false);
    expect(createSnapshot(without, 0).vitals.systolic).toBeNull();
    expect(createSnapshot(again, 0).flags.pulsePresent).toBe(true);
  });

  it("PM-03 follows a change of the paced vitals in the next snapshot", () => {
    const paced = capturing(sinusPatient());
    const changed = apply(paced, { type: "setPacingResponse", pacedVitals: PACED });
    const low = apply(paced, {
      type: "setPacingResponse",
      pacedVitals: { systolic: 49, diastolic: 30, spo2: 90 },
    });

    expect(createSnapshot(changed, 0).vitals).toMatchObject({
      systolic: 80,
      diastolic: 40,
      mean: 53,
      spo2: 90,
    });
    expect(createSnapshot(low, 0).flags.pulsePresent).toBe(false);
    expect(createSnapshot(low, 0).vitals.spo2).toBeNull();
  });

  it("PM-03 follows a change of the capture threshold: a threshold above the current ends the capture", () => {
    const paced = capturing(sinusPatient());
    const raised = apply(paced, { type: "setPacingResponse", captureThresholdMa: 81 });
    const atCurrent = apply(paced, { type: "setPacingResponse", captureThresholdMa: 80 });

    expect(createSnapshot(paced, 0).vitals.hr).toBe(100);
    expect(createSnapshot(raised, 0).vitals).toMatchObject({ hr: 80, systolic: 120 });
    expect(createSnapshot(atCurrent, 0).vitals).toMatchObject({ hr: 100, systolic: 90 });
  });
});

describe("applyCommand setEcgPathology (PX-05)", () => {
  const STEMI: PatientCommand = {
    type: "setEcgPathology",
    preset: "stemiProximalLad",
    stMm: 4.5,
    stage: "acute",
  };
  const NOTHING: PatientCommand = {
    type: "setEcgPathology",
    preset: "none",
    stMm: null,
    stage: null,
  };

  function applyAt(state: PatientState, command: PatientCommand, atMs: number): PatientState {
    const { context, clock } = fixtureContext();
    clock.advanceTo(atMs);
    return applyCommand(state, command, context);
  }

  it("PX-05 starts a patient without a pathology", () => {
    expect(sinusPatient().ecgPathology).toEqual({
      preset: "none",
      stMm: null,
      stage: null,
      sinceMs: 0,
      previous: { preset: "none", stMm: null, stage: null },
    });
  });

  it("PX-05 sets the value at once with the session time of the command as sinceMs", () => {
    const next = applyAt(sinusPatient(), STEMI, 9_500.7);

    expect(next.ecgPathology).toEqual({
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
      sinceMs: 9_500,
      previous: { preset: "none", stMm: null, stage: null },
    });
  });

  it("PX-05 keeps the value before the change as previous, and only that value", () => {
    const first = applyAt(sinusPatient(), STEMI, 1_000);
    const second = applyAt(
      first,
      { type: "setEcgPathology", preset: "deWinter", stMm: 2, stage: null },
      2_000,
    );
    const third = applyAt(second, NOTHING, 3_000);

    expect(second.ecgPathology.previous).toEqual({
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
    });
    expect(second.ecgPathology.sinceMs).toBe(2_000);
    expect(third.ecgPathology).toEqual({
      preset: "none",
      stMm: null,
      stage: null,
      sinceMs: 3_000,
      previous: { preset: "deWinter", stMm: 2, stage: null },
    });
  });

  it("PX-05 moves sinceMs and previous also when the new value equals the old one", () => {
    const first = applyAt(sinusPatient(), STEMI, 1_000);
    const again = applyAt(first, STEMI, 4_000);

    expect(again.ecgPathology).toEqual({
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
      sinceMs: 4_000,
      previous: { preset: "stemiProximalLad", stMm: 4.5, stage: "acute" },
    });
  });

  it("PX-05 changes nothing but the pathology and seq, and starts no trend", () => {
    const before = { ...sinusPatient(), seq: 4 };
    const next = applyAt(before, STEMI, 500);

    expect({ ...next, ecgPathology: before.ecgPathology, seq: before.seq }).toEqual(before);
    expect(next.seq).toBe(5);
    expect(next.vitals).toBe(before.vitals);
    expect(next.rhythm).toBe(before.rhythm);
  });

  it("PX-05 does not change the state it is given", () => {
    expect(() => applyAt(deepFreeze(sinusPatient()), STEMI, 0)).not.toThrow();
  });

  it.each<PatientCommand>([
    { type: "setRhythm", rhythmId: rhythmId("ventricular-fibrillation") },
    { type: "setRhythm", rhythmId: rhythmId("sinus"), keepVitals: true },
    { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
    { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 5_000, vitalsOnly: true },
    { type: "setVitals", vitals: { hr: 60 }, transitionMs: 1_000 },
    { type: "setAttachment", attachment: "pads", value: false },
    { type: "setFlags", flags: { motion: true } },
    { type: "setPacingResponse", mechanicalCapture: false },
  ])("PX-05 $type keeps the pathology", (command) => {
    const pathological = applyAt(sinusPatient(), STEMI, 1_000);
    const next = applyAt(pathological, command, 2_000);

    expect(next.ecgPathology).toBe(pathological.ecgPathology);
  });

  it("PX-05 keeps the pathology across a device action", () => {
    const pathological = applyAt(sinusPatient(), STEMI, 1_000);
    const next = applyDeviceAction(
      pathological,
      DeviceActionSchema.parse({
        type: "pacingChanged",
        on: true,
        rateBpm: 100,
        currentMa: 80,
        mode: "demand",
        paused: false,
        at: 2_000,
      }),
      fixtureContext().context,
    );

    expect(next.ecgPathology).toBe(pathological.ecgPathology);
  });
});

describe("RP-05 applyCommand setHemodynamics", () => {
  const unstable: PatientCommand = {
    type: "setHemodynamics",
    value: "unstable",
    transitionMs: 10_000,
  };
  const stable: PatientCommand = { type: "setHemodynamics", value: "stable", transitionMs: 0 };

  it("RP-05 starts unset", () => {
    expect(sinusPatient().hemodynamics).toBeNull();
    expect(createSnapshot(sinusPatient(), 0).hemodynamics).toBeNull();
  });

  it("RP-05 sets unstable with the vitals of the preset rosc over the transition", () => {
    const state = sinusPatient();
    const next = applyCommand(state, unstable, fixtureContext().context);

    expect(next.hemodynamics).toBe("unstable");
    expect(createSnapshot(next, 0).hemodynamics).toBe("unstable");
    expect(next.rhythm).toBe(state.rhythm);
    expect(vitalsAt(next, 0)).toMatchObject({ hr: 80, spo2: 98, systolic: 120 });
    expect(vitalsAt(next, 10_000)).toMatchObject({
      hr: 80,
      spo2: 92,
      systolic: 90,
      diastolic: 60,
      etco2: 35,
      rr: 20,
    });
  });

  it("RP-05 sets stable with the vitals of the preset normal at once", () => {
    const worse = applyCommand(sinusPatient(), unstable, fixtureContext().context);
    const next = applyCommand(worse, stable, fixtureContext(20_000).context);

    expect(next.hemodynamics).toBe("stable");
    expect(vitalsAt(next, 20_000)).toMatchObject({
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      etco2: 38,
      rr: 16,
    });
  });

  it("RP-05 keeps the rate of the rhythm and the flags", () => {
    const fixture = fixtureContext();
    const withFlag = applyCommand(
      sinusPatient(),
      { type: "setFlags", flags: { cprInProgress: true } },
      fixture.context,
    );
    const next = applyCommand(withFlag, unstable, fixture.context);

    expect(next.rhythm).toBe(withFlag.rhythm);
    expect(next.rateFollow).toBeNull();
    expect(next.flags).toEqual(withFlag.flags);
  });

  it("RP-05 keeps the state through a setRhythm to a perfusing rhythm", () => {
    const fixture = fixtureContext();
    const set = applyCommand(sinusPatient(), unstable, fixture.context);

    const next = applyCommand(
      set,
      { type: "setRhythm", rhythmId: rhythmId("sinus"), keepVitals: true },
      fixture.context,
    );

    expect(next.hemodynamics).toBe("unstable");
  });

  it.each(["ventricular-fibrillation", "asystole"])(
    "RP-05 resets the state to unset by a setRhythm to the non-perfusing rhythm %s",
    (key) => {
      const fixture = fixtureContext();
      const set = applyCommand(sinusPatient(), stable, fixture.context);

      const next = applyCommand(
        set,
        { type: "setRhythm", rhythmId: rhythmId(key) },
        fixture.context,
      );

      expect(set.hemodynamics).toBe("stable");
      expect(next.hemodynamics).toBeNull();
      expect(createSnapshot(next, 0).hemodynamics).toBeNull();
    },
  );

  it("RP-05 refuses the command when the catalogue has no preset for the state", () => {
    const fixture = fixtureContext();
    const withoutPresets = {
      ...fixture.context,
      catalogue: { ...fixture.context.catalogue, preset: (): undefined => undefined },
    };

    expect(codeOf(() => applyCommand(sinusPatient(), unstable, withoutPresets))).toBe(
      "UNKNOWN_PRESET",
    );
  });
});

describe("RP-05 RP-07 hemodynamicsPresetId", () => {
  it("RP-05 RP-07 names the preset normal for stable and rosc for unstable", () => {
    expect(hemodynamicsPresetId("stable")).toBe("normal");
    expect(hemodynamicsPresetId("unstable")).toBe("rosc");
  });
});
