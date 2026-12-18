import { describe, expect, it } from "vitest";

import { PresetIdSchema, RhythmIdSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { applyCommand } from "./apply-command.js";
import { createPatientCatalogue } from "./catalogue/create-patient-catalogue.js";
import { fixtureContext, sinusPatient } from "./fixtures.test-support.js";
import { mechanicalCaptureRule } from "./pacing-response.js";
import { createRhythm } from "./rhythm.js";
import { createSnapshot } from "./snapshot.js";

import type { PatientCommand } from "./apply-command.js";
import type { PatientState } from "./patient-state.js";

const catalogue = createPatientCatalogue();
const context = { ...fixtureContext().context, catalogue };

function apply(state: PatientState, command: PatientCommand): PatientState {
  return applyCommand(state, command, context);
}

function setRhythm(state: PatientState, key: string): PatientState {
  return apply(state, { type: "setRhythm", rhythmId: RhythmIdSchema.parse(key) });
}

/** A patient whose pacing (200 ppm, 80 mA) captures every rhythm of the tests electrically. */
function paced(key: string): PatientState {
  const pacing = { on: true, rateBpm: 200, currentMa: 80, paused: false, updatedAtMs: 0 };
  return setRhythm({ ...sinusPatient(), pacing }, key);
}

function shownCapture(state: PatientState): boolean {
  return createSnapshot(state, 0).pacingResponse.mechanicalCapture;
}

const SWITCH_ON: PatientCommand = { type: "setPacingResponse", mechanicalCapture: true };

describe("mechanicalCaptureRule (PM-03)", () => {
  function rhythmOf(key: string): PatientRhythm {
    const definition = catalogue.rhythm(RhythmIdSchema.parse(key));
    if (definition === undefined) {
      throw new Error(`The catalogue has no rhythm '${key}'`);
    }
    return createRhythm(definition, {}, 1, sinusPatient().rhythm.startedAtMs);
  }

  it.each([
    ["vf", "never"],
    ["vf-coarse", "never"],
    ["vf-fine", "never"],
    ["polymorphic-vt", "never"],
    ["vt-pulseless", "never"],
    ["asystole", "switchedOn"],
    ["pea", "switchedOn"],
    ["vt-pulse", "response"],
    ["idioventricular", "response"],
    ["sinus-bradycardia", "response"],
  ] as const)("PM-03 gives %s the rule %s", (key, rule) => {
    expect(mechanicalCaptureRule(rhythmOf(key))).toBe(rule);
  });
});

describe("mechanical capture during an arrest (PM-03)", () => {
  it.each(["vf", "polymorphic-vt", "vt-pulseless"])(
    "PM-03 gives no pulse in %s, also after mechanical capture is switched on",
    (key) => {
      const snapshot = createSnapshot(apply(paced(key), SWITCH_ON), 0);

      expect(snapshot.flags).toMatchObject({ pacingCaptured: true, pulsePresent: false });
      expect(snapshot.vitals.systolic).toBeNull();
      expect(snapshot.pacingResponse.mechanicalCapture).toBe(false);
    },
  );

  it.each(["asystole", "pea"])("PM-03 gives %s a pulse only after it is switched on", (key) => {
    const before = createSnapshot(paced(key), 0);
    const after = createSnapshot(apply(paced(key), SWITCH_ON), 0);

    expect(before.flags).toMatchObject({ pacingCaptured: true, pulsePresent: false });
    expect(before.pacingResponse.mechanicalCapture).toBe(false);
    expect(after.flags.pulsePresent).toBe(true);
    expect(after.vitals).toMatchObject({ systolic: 90, diastolic: 55, spo2: 94 });
    expect(after.pacingResponse.mechanicalCapture).toBe(true);
  });

  it("PM-03 keeps the switch through the other fields and a new rate, and can switch it off", () => {
    const on = apply(paced("pea"), SWITCH_ON);
    const raised = apply(on, { type: "setPacingResponse", captureThresholdMa: 75 });

    expect(shownCapture(raised)).toBe(true);
    expect(shownCapture(setRhythm(on, "pea"))).toBe(true);
    expect(shownCapture(apply(on, { type: "setPacingResponse", mechanicalCapture: false }))).toBe(
      false,
    );
  });

  it("PM-03 switches it off with the next rhythm and keeps the response of perfusing rhythms", () => {
    const on = apply(paced("asystole"), SWITCH_ON);

    expect(shownCapture(setRhythm(on, "pea"))).toBe(false);
    expect(shownCapture(setRhythm(setRhythm(on, "vf"), "asystole"))).toBe(false);
    expect(shownCapture(setRhythm(on, "sinus-bradycardia"))).toBe(true);
  });

  it("PM-03 keeps a perfusing patient without mechanical capture so after an arrest", () => {
    const without = apply(paced("sinus-bradycardia"), {
      type: "setPacingResponse",
      mechanicalCapture: false,
    });
    const arrested = apply(setRhythm(without, "asystole"), SWITCH_ON);

    expect(shownCapture(arrested)).toBe(true);
    expect(shownCapture(setRhythm(arrested, "sinus-bradycardia"))).toBe(false);
  });

  it.each(["vf", "polymorphic-vt", "vt-pulseless"])(
    "PM-03 ignores mechanicalCapture during %s: the next perfusing rhythm keeps its own value",
    (key) => {
      const without = apply(paced("sinus-bradycardia"), {
        type: "setPacingResponse",
        mechanicalCapture: false,
      });
      const arrested = apply(setRhythm(without, key), {
        type: "setPacingResponse",
        mechanicalCapture: true,
        captureThresholdMa: 75,
      });
      const recovered = setRhythm(arrested, "sinus-bradycardia");

      expect(shownCapture(recovered)).toBe(false);
      expect(createSnapshot(recovered, 0).flags.pulsePresent).toBe(false);
      expect(recovered.pacingResponse.captureThresholdMa).toBe(75);
      expect(shownCapture(setRhythm(arrested, "asystole"))).toBe(false);
    },
  );

  it("PM-03 starts an arrest set by a preset without mechanical capture", () => {
    const state = apply(paced("sinus-bradycardia"), {
      type: "applyPreset",
      presetId: PresetIdSchema.parse("asystole"),
      transitionMs: 0,
    });

    expect(shownCapture(state)).toBe(false);
  });
});
