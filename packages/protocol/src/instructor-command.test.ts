import { describe, expect, expectTypeOf, it } from "vitest";

import { AttachmentsSchema } from "./attachments.js";
import { instructorCommandInputs } from "./fixtures.test-support.js";
import {
  AnalysisOverrideSchema,
  ApplyPresetPayloadSchema,
  CheckedSetPacingResponsePayloadSchema,
  InstructorCommandSchema,
  MAX_TRANSITION_MS,
  RemoveDevicePayloadSchema,
  SetAttachmentPayloadSchema,
  SetAuxPowerPayloadSchema,
  SetBatteryPayloadSchema,
  SetDefaultSetupProfilePayloadSchema,
  SetDeviceLabelPayloadSchema,
  SetFlagsPayloadSchema,
  SetHemodynamicsPayloadSchema,
  SetPacingResponsePayloadSchema,
  SetRhythmPayloadSchema,
  SetTherapyCablePayloadSchema,
  SetVitalsPayloadSchema,
  SettableFlagsSchema,
  SwitchAttachmentSchema,
  TransitionMsSchema,
} from "./instructor-command.js";
import { MAX_ECG_AMPLITUDE_MV, MAX_RATE_BPM } from "./patient-rhythm.js";

import type { InstructorCommand, InstructorCommandType } from "./instructor-command.js";

const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";

const COMMAND_TYPES = [
  "setRhythm",
  "setVitals",
  "applyPreset",
  "setHemodynamics",
  "setAttachment",
  "setFlags",
  "setPacingResponse",
  "setEcgPathology",
  "selectScenario",
  "confirmTransition",
  "rejectTransition",
  "fireTransition",
  "goToPhase",
  "setTransitionMode",
  "endScenario",
  "setPatientFromPhase",
  "setNextAnalysisOverride",
  "setNextShockOutcome",
  "setNextNibpFailure",
  "failNibpNow",
  "setDeviceSetupProfile",
  "setDefaultSetupProfile",
  "setBattery",
  "setAuxPower",
  "setTherapyCable",
  "startRun",
  "endRun",
  "restartCycle",
  "pauseRun",
  "resumeRun",
  "recordAnalysis",
  "setDeviceLabel",
  "removeDevice",
  "recordEvent",
  "amendEvent",
  "retractEvent",
  "annotateEvent",
  "markCriterion",
  "setCategoryNote",
  "endSession",
] as const;

function fixtures(type: InstructorCommandType): readonly Record<string, unknown>[] {
  return instructorCommandInputs()
    .filter((command) => command.type === type)
    .map((command) => ({ ...command }));
}

function first(type: InstructorCommandType): Record<string, unknown> {
  const [found] = fixtures(type);
  if (found === undefined) {
    throw new Error(`missing fixture for ${type}`);
  }
  return found;
}

function ok(value: unknown): boolean {
  return InstructorCommandSchema.safeParse(value).success;
}

describe("InstructorCommandSchema", () => {
  it("has a fixture for every v1 command type, and two for setAttachment", () => {
    for (const type of COMMAND_TYPES) {
      expect(fixtures(type).length).toBeGreaterThan(0);
    }
    expect(fixtures("setAttachment")).toHaveLength(2);
    expect(instructorCommandInputs()).toHaveLength(COMMAND_TYPES.length + 1);
  });

  it.each(instructorCommandInputs().map((command) => [command.type, command] as const))(
    "round-trips the %s command",
    (_type, command) => {
      const parsed = InstructorCommandSchema.parse(command);

      expect(parsed).toEqual(command);
      expect(InstructorCommandSchema.parse(JSON.parse(JSON.stringify(parsed)) as unknown)).toEqual(
        parsed,
      );
    },
  );

  it.each(instructorCommandInputs().map((command) => [command.type, command] as const))(
    "rejects the %s command with an extra key",
    (_type, command) => {
      expect(ok({ ...command, extra: 1 })).toBe(false);
    },
  );

  it.each([
    ["an unknown type", { type: "setRhytm", rhythmId: "sinus" }],
    ["a missing type", { rhythmId: "sinus" }],
    ["a device action type", { type: "defibrillate", energyJ: 200 }],
    ["a type of the wrong case", { type: "SetRhythm", rhythmId: "sinus" }],
    ["fields of another command", { type: "endSession", rhythmId: "sinus" }],
    ["a non-object", "endSession"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(ok(value)).toBe(false);
  });

  it("narrows on type, and on attachment for setAttachment", () => {
    const parsed: InstructorCommand = InstructorCommandSchema.parse(first("setRhythm"));

    expect(parsed.type === "setRhythm" ? parsed.rhythmId : undefined).toBe(
      "ventricular-fibrillation",
    );
    expectTypeOf<InstructorCommandType>().toEqualTypeOf<(typeof COMMAND_TYPES)[number]>();
  });
});

describe("NIBP failure commands", () => {
  const KINDS = ["weakPulse", "motion", "timeOut", "overpressure", "airLeak"];

  it.each(KINDS)("setNextNibpFailure accepts the failure kind %s", (kind) => {
    expect(ok({ type: "setNextNibpFailure", deviceInstanceId: INSTANCE_ID, kind })).toBe(true);
  });

  it("setNextNibpFailure accepts null (clears the armed failure) and refuses a missing kind", () => {
    const base = { type: "setNextNibpFailure", deviceInstanceId: INSTANCE_ID };

    expect(ok({ ...base, kind: null })).toBe(true);
    expect(InstructorCommandSchema.parse({ ...base, kind: null })).toEqual({ ...base, kind: null });
    expect(ok(base)).toBe(false);
    expect(ok({ ...base, kind: undefined })).toBe(false);
  });

  it.each(KINDS)("failNibpNow accepts the failure kind %s", (kind) => {
    expect(ok({ type: "failNibpNow", deviceInstanceId: INSTANCE_ID, kind })).toBe(true);
  });

  it.each(["setNextNibpFailure", "failNibpNow"])(
    "%s refuses an unknown kind, a missing device, a bad device id and an extra field",
    (type) => {
      const good = { type, deviceInstanceId: INSTANCE_ID, kind: "motion" };

      expect(ok(good)).toBe(true);
      for (const kind of ["automatic", "WeakPulse", "weak-pulse", "", 1, true]) {
        expect(ok({ ...good, kind })).toBe(false);
      }
      expect(ok({ type, kind: "motion" })).toBe(false);
      expect(ok({ ...good, deviceInstanceId: "dev-1" })).toBe(false);
      expect(ok({ ...good, extra: 1 })).toBe(false);
    },
  );

  it("failNibpNow refuses null (there is nothing to clear)", () => {
    expect(ok({ type: "failNibpNow", deviceInstanceId: INSTANCE_ID, kind: null })).toBe(false);
  });

  it("refuses the server-written pacingCaptureChanged as an instructor command", () => {
    expect(
      ok({
        type: "pacingCaptureChanged",
        deviceInstanceId: INSTANCE_ID,
        captured: true,
        mechanical: false,
      }),
    ).toBe(false);
  });
});

describe("setRhythm", () => {
  it("accepts a rhythm id alone", () => {
    expect(SetRhythmPayloadSchema.parse({ rhythmId: "sinus" })).toEqual({ rhythmId: "sinus" });
  });

  it("accepts the rate and amplitude boundaries", () => {
    for (const rateBpm of [0, MAX_RATE_BPM]) {
      expect(ok({ type: "setRhythm", rhythmId: "sinus", rateBpm })).toBe(true);
    }
    for (const amplitudeMv of [0, MAX_ECG_AMPLITUDE_MV]) {
      expect(ok({ type: "setRhythm", rhythmId: "sinus", amplitudeMv })).toBe(true);
    }
  });

  it("accepts keepVitals as a boolean and rejects other values", () => {
    expect(SetRhythmPayloadSchema.parse({ rhythmId: "sinus", keepVitals: true })).toEqual({
      rhythmId: "sinus",
      keepVitals: true,
    });
    expect(ok({ type: "setRhythm", rhythmId: "sinus", keepVitals: false })).toBe(true);
    expect(ok({ type: "setRhythm", rhythmId: "sinus", keepVitals: "yes" })).toBe(false);
    expect(ok({ type: "setRhythm", rhythmId: "sinus", keepVitals: null })).toBe(false);
  });

  it.each([
    ["a missing rhythm id", { type: "setRhythm" }],
    ["an invalid rhythm id", { type: "setRhythm", rhythmId: "Sinus Rhythm" }],
    ["a negative rate", { type: "setRhythm", rhythmId: "sinus", rateBpm: -1 }],
    ["a rate above the maximum", { type: "setRhythm", rhythmId: "sinus", rateBpm: 301 }],
    ["a null rate", { type: "setRhythm", rhythmId: "sinus", rateBpm: null }],
    ["a negative amplitude", { type: "setRhythm", rhythmId: "sinus", amplitudeMv: -0.1 }],
    ["an amplitude above the maximum", { type: "setRhythm", rhythmId: "sinus", amplitudeMv: 31 }],
  ])("rejects %s", (_label, value) => {
    expect(ok(value)).toBe(false);
  });
});

describe("setVitals and applyPreset", () => {
  it("accepts an empty vitals set and every boundary of transitionMs", () => {
    expect(SetVitalsPayloadSchema.parse({ vitals: {}, transitionMs: 0 })).toEqual({
      vitals: {},
      transitionMs: 0,
    });
    expect(TransitionMsSchema.safeParse(MAX_TRANSITION_MS).success).toBe(true);
  });

  it("rejects transitionMs below 0, above one hour, fractional or missing", () => {
    for (const transitionMs of [-1, MAX_TRANSITION_MS + 1, 0.5, "5", null, undefined]) {
      expect(ok({ type: "setVitals", vitals: { hr: 60 }, transitionMs })).toBe(false);
      expect(ok({ type: "applyPreset", presetId: "rosc", transitionMs })).toBe(false);
    }
  });

  it.each([
    ["a vital above its maximum", { hr: 301 }],
    ["a vital below its minimum", { temperatureC: 19.9 }],
    ["a null vital", { spo2: null }],
    ["an unknown vital", { glucose: 5 }],
  ])("rejects setVitals with %s", (_label, vitals) => {
    expect(ok({ type: "setVitals", vitals, transitionMs: 0 })).toBe(false);
  });

  it("rejects setVitals without vitals", () => {
    expect(ok({ type: "setVitals", transitionMs: 0 })).toBe(false);
  });

  it("US-01 accepts vitalsOnly as an optional boolean", () => {
    const base = { type: "applyPreset", presetId: "rosc", transitionMs: 0 };

    expect(ok(base)).toBe(true);
    expect(ok({ ...base, vitalsOnly: true })).toBe(true);
    expect(ok({ ...base, vitalsOnly: false })).toBe(true);
    expect(ok({ ...base, vitalsOnly: "true" })).toBe(false);
    expect(ok({ ...base, vitalsOnly: null })).toBe(false);
    expect(ApplyPresetPayloadSchema.parse({ presetId: "rosc", transitionMs: 0 })).toEqual({
      presetId: "rosc",
      transitionMs: 0,
    });
  });

  it("rejects an invalid or missing preset id", () => {
    expect(ApplyPresetPayloadSchema.safeParse({ transitionMs: 0 }).success).toBe(false);
    expect(ok({ type: "applyPreset", presetId: "ROSC", transitionMs: 0 })).toBe(false);
  });
});

describe("setAttachment", () => {
  it("SwitchAttachmentSchema plus ecgLeads cover exactly the attachments", () => {
    expect([...SwitchAttachmentSchema.options, "ecgLeads"].sort()).toEqual(
      Object.keys(AttachmentsSchema.shape).sort(),
    );
  });

  it.each(SwitchAttachmentSchema.options)("accepts %s with a boolean", (attachment) => {
    expect(ok({ type: "setAttachment", attachment, value: true })).toBe(true);
    expect(ok({ type: "setAttachment", attachment, value: false })).toBe(true);
  });

  it.each(SwitchAttachmentSchema.options)("rejects %s with a non-boolean value", (attachment) => {
    expect(ok({ type: "setAttachment", attachment, value: "on" })).toBe(false);
    expect(ok({ type: "setAttachment", attachment, value: { set: "none", off: [] } })).toBe(false);
  });

  it("accepts ecgLeads with a lead set and the electrodes that are off", () => {
    expect(
      SetAttachmentPayloadSchema.parse({
        attachment: "ecgLeads",
        value: { set: "limb3", off: ["RA"] },
      }),
    ).toEqual({ attachment: "ecgLeads", value: { set: "limb3", off: ["RA"] } });
  });

  it.each([
    ["a boolean value", true],
    ["an unknown lead set", { set: "limb4", off: [] }],
    ["an unknown electrode", { set: "limb3", off: ["V9"] }],
    ["a duplicate electrode", { set: "limb3", off: ["RA", "RA"] }],
    ["a missing off list", { set: "limb3" }],
  ])("rejects ecgLeads with %s", (_label, value) => {
    expect(ok({ type: "setAttachment", attachment: "ecgLeads", value })).toBe(false);
  });

  it.each([
    ["an unknown attachment", { type: "setAttachment", attachment: "temp", value: true }],
    ["a missing attachment", { type: "setAttachment", value: true }],
    ["a missing value", { type: "setAttachment", attachment: "pads" }],
  ])("rejects %s", (_label, value) => {
    expect(ok(value)).toBe(false);
  });
});

describe("setFlags", () => {
  it("SettableFlagsSchema leaves out the derived pulse flag and cprQuality", () => {
    expect(Object.keys(SettableFlagsSchema.shape)).toEqual([
      "cprInProgress",
      "motion",
      "ecgNoise",
      "forceMeasurable",
    ]);
  });

  it("accepts any subset of the settable flags", () => {
    expect(SetFlagsPayloadSchema.parse({ flags: {} })).toEqual({ flags: {} });
    expect(ok({ type: "setFlags", flags: { ecgNoise: true } })).toBe(true);
    expect(
      ok({ type: "setFlags", flags: { cprInProgress: true, motion: true, ecgNoise: false } }),
    ).toBe(true);
  });

  it("accepts forceMeasurable true and false and rejects a non-boolean", () => {
    expect(ok({ type: "setFlags", flags: { forceMeasurable: true } })).toBe(true);
    expect(ok({ type: "setFlags", flags: { forceMeasurable: false } })).toBe(true);
    expect(ok({ type: "setFlags", flags: { forceMeasurable: "yes" } })).toBe(false);
    expect(ok({ type: "setFlags", flags: { forceMeasurable: null } })).toBe(false);
  });

  it.each([
    ["pulsePresent", { pulsePresent: true }],
    ["pacingCaptured", { pacingCaptured: true }],
    ["cprQuality", { cprQuality: 0.5 }],
    ["an unknown flag", { shivering: true }],
    ["a non-boolean flag", { motion: 1 }],
    ["a null flag", { motion: null }],
  ])("rejects %s", (_label, flags) => {
    expect(ok({ type: "setFlags", flags })).toBe(false);
  });

  it("rejects setFlags without flags", () => {
    expect(ok({ type: "setFlags" })).toBe(false);
  });
});

describe("setPacingResponse", () => {
  const PACED = { systolic: 90, diastolic: 55, spo2: 94 };

  it.each([
    ["the threshold alone", { captureThresholdMa: 70 }],
    ["mechanicalCapture alone", { mechanicalCapture: false }],
    ["the paced vitals alone", { pacedVitals: PACED }],
    ["all fields", { captureThresholdMa: 0, mechanicalCapture: true, pacedVitals: PACED }],
  ])("PM-06 accepts %s", (_label, fields) => {
    expect(ok({ type: "setPacingResponse", ...fields })).toBe(true);
  });

  it("PM-06 refuses a command without any field, also with undefined fields", () => {
    expect(ok({ type: "setPacingResponse" })).toBe(false);
    expect(ok({ type: "setPacingResponse", mechanicalCapture: undefined })).toBe(false);
    expect(CheckedSetPacingResponsePayloadSchema.safeParse({}).success).toBe(false);
    expect(SetPacingResponsePayloadSchema.safeParse({}).success).toBe(true);
  });

  it.each([
    ["a threshold below 0", { captureThresholdMa: -1 }],
    ["a threshold above 200 mA", { captureThresholdMa: 201 }],
    ["a non-numeric threshold", { captureThresholdMa: "70" }],
    ["a non-boolean mechanicalCapture", { mechanicalCapture: "yes" }],
    ["a null mechanicalCapture", { mechanicalCapture: null }],
    ["systolic above 250", { pacedVitals: { ...PACED, systolic: 251 } }],
    ["diastolic above 150", { pacedVitals: { ...PACED, diastolic: 151 } }],
    ["SpO2 above 100", { pacedVitals: { ...PACED, spo2: 101 } }],
    ["SpO2 below 0", { pacedVitals: { ...PACED, spo2: -1 } }],
    ["paced vitals without SpO2", { pacedVitals: { systolic: 90, diastolic: 55 } }],
    ["paced vitals with a mean", { pacedVitals: { ...PACED, mean: 67 } }],
    ["null paced vitals", { pacedVitals: null }],
    ["an unknown field", { mechanicalCapture: true, rateBpm: 60 }],
  ])("PM-06 refuses %s", (_label, fields) => {
    expect(ok({ type: "setPacingResponse", ...fields })).toBe(false);
  });

  it("PM-06 accepts the bounds of every field", () => {
    expect(
      ok({
        type: "setPacingResponse",
        captureThresholdMa: 200,
        pacedVitals: { systolic: 250, diastolic: 150, spo2: 100 },
      }),
    ).toBe(true);
    expect(
      ok({
        type: "setPacingResponse",
        pacedVitals: { systolic: 0, diastolic: 0, spo2: 0 },
      }),
    ).toBe(true);
  });
});

describe("setEcgPathology", () => {
  const VALID = { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 4.5, stage: "acute" };

  it("accepts the value of every kind of preset", () => {
    for (const fields of [
      VALID,
      { type: "setEcgPathology", preset: "none", stMm: null, stage: null },
      { type: "setEcgPathology", preset: "deWinter", stMm: 2, stage: null },
      { type: "setEcgPathology", preset: "wellensB", stMm: null, stage: null },
    ]) {
      expect(ok(fields)).toBe(true);
      expect(InstructorCommandSchema.parse(fields)).toEqual(fields);
    }
  });

  it.each([
    ["a missing preset", { stMm: 4.5, stage: "acute" }],
    ["a missing stMm", { preset: "stemiProximalLad", stage: "acute" }],
    ["a missing stage", { preset: "stemiProximalLad", stMm: 4.5 }],
    ["an unknown preset", { preset: "stemiLateral", stMm: 4.5, stage: "acute" }],
    ["an unknown stage", { preset: "stemiProximalLad", stMm: 4.5, stage: "late" }],
    ["ST below the range", { preset: "stemiProximalLad", stMm: 0, stage: "acute" }],
    ["ST above the range", { preset: "stemiProximalLad", stMm: 10.5, stage: "acute" }],
    ["ST off the step grid", { preset: "stemiProximalLad", stMm: 4.25, stage: "acute" }],
    ["an ST value for a fixed preset", { preset: "hyperacuteT", stMm: 1, stage: null }],
    ["a stage for a fixed preset", { preset: "wellensA", stMm: null, stage: "acute" }],
    ["a stage for an NSTE preset", { preset: "nsteLateral", stMm: 1.5, stage: "acute" }],
    ["an ST value for none", { preset: "none", stMm: 1, stage: null }],
    ["a stage for none", { preset: "none", stMm: null, stage: "acute" }],
    ["a string ST value", { preset: "stemiProximalLad", stMm: "4.5", stage: "acute" }],
    ["an extra field", { preset: "none", stMm: null, stage: null, sinceMs: 0 }],
  ])("refuses %s", (_label, fields) => {
    expect(ok({ type: "setEcgPathology", ...fields })).toBe(false);
  });
});

describe("removed commands", () => {
  it.each([
    ["giveMedication", { medicationId: "atropine", doseText: "1 mg" }],
    ["startScenario", { scenarioId: "witnessed-vf-arrest" }],
    ["pauseScenario", {}],
    ["resumeScenario", {}],
    ["stopScenario", {}],
    ["triggerManual", { triggerId: "family-arrives" }],
    ["selectChecklist", { checklistId: "als-adult" }],
    ["selectChecklist", { checklistId: null }],
  ])("refuses the removed command %s", (type, payload) => {
    expect(ok({ type, ...payload })).toBe(false);
  });
});

describe("scenario commands", () => {
  it.each([
    ["a scenario id", { scenarioId: "als-adult" }],
    ["null (the manual mode)", { scenarioId: null }],
  ])("selectScenario accepts %s", (_label, payload) => {
    expect(ok({ type: "selectScenario", ...payload })).toBe(true);
  });

  it.each([
    ["no scenario id", {}],
    ["an undefined scenario id", { scenarioId: undefined }],
    ["an invalid scenario id", { scenarioId: "ALS Adult" }],
    ["an empty scenario id", { scenarioId: "" }],
    ["a number", { scenarioId: 1 }],
  ])("selectScenario rejects %s", (_label, payload) => {
    expect(ok({ type: "selectScenario", ...payload })).toBe(false);
  });

  it.each(["confirmTransition", "rejectTransition", "endScenario", "setPatientFromPhase"])(
    "%s takes no fields",
    (type) => {
      expect(ok({ type })).toBe(true);
      expect(ok({ type, scenarioId: "als-adult" })).toBe(false);
    },
  );

  it.each([0, 1, 5])("fireTransition accepts the index %j (0 to 5)", (transitionIndex) => {
    expect(ok({ type: "fireTransition", transitionIndex })).toBe(true);
  });

  it.each([-1, 6, 1.5, "1", null, undefined])(
    "fireTransition rejects the index %j",
    (transitionIndex) => {
      expect(ok({ type: "fireTransition", transitionIndex })).toBe(false);
    },
  );

  it("goToPhase needs a valid phase id", () => {
    expect(ok({ type: "goToPhase", phaseId: "vf-second-cycle" })).toBe(true);
    expect(ok({ type: "goToPhase" })).toBe(false);
    expect(ok({ type: "goToPhase", phaseId: "VF" })).toBe(false);
    expect(ok({ type: "goToPhase", phaseId: "" })).toBe(false);
  });

  it.each(["auto", "ask"])("setTransitionMode accepts %s", (mode) => {
    expect(ok({ type: "setTransitionMode", mode })).toBe(true);
  });

  it.each(["manual", "", "AUTO", null, undefined])("setTransitionMode rejects %j", (mode) => {
    expect(ok({ type: "setTransitionMode", mode })).toBe(false);
  });
});

describe("device commands", () => {
  it.each(["shock", "noShock", "auto"])("setNextAnalysisOverride accepts %s", (decision) => {
    expect(ok({ type: "setNextAnalysisOverride", decision })).toBe(true);
  });

  it.each(["no-shock", "", "SHOCK", null, undefined])(
    "setNextAnalysisOverride rejects %j",
    (decision) => {
      expect(ok({ type: "setNextAnalysisOverride", decision })).toBe(false);
    },
  );

  it("setDeviceSetupProfile needs a device instance and a profile id", () => {
    const valid = {
      type: "setDeviceSetupProfile",
      deviceInstanceId: INSTANCE_ID,
      profileId: "ems",
    };

    expect(ok(valid)).toBe(true);
    expect(ok({ ...valid, deviceInstanceId: "dev-1" })).toBe(false);
    expect(ok({ ...valid, profileId: "EMS" })).toBe(false);
    expect(ok({ type: "setDeviceSetupProfile", deviceInstanceId: INSTANCE_ID })).toBe(false);
  });

  it("setDefaultSetupProfile needs a known device model and a profile id", () => {
    const valid = {
      type: "setDefaultSetupProfile",
      deviceId: "monitor-l15",
      profileId: "aed-training",
    };

    expect(ok(valid)).toBe(true);
    expect(SetDefaultSetupProfilePayloadSchema.safeParse(valid).success).toBe(false);
    expect(ok({ ...valid, deviceId: "monitor-x9" })).toBe(false);
    expect(ok({ ...valid, profileId: "aedTraining" })).toBe(false);
    expect(ok({ type: "setDefaultSetupProfile", deviceId: "monitor-l15" })).toBe(false);
    expect(ok({ type: "setDefaultSetupProfile", profileId: "factory" })).toBe(false);
    expect(ok({ ...valid, deviceInstanceId: INSTANCE_ID })).toBe(false);
  });
});

describe("setMonitorModel (removed)", () => {
  it.each(["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"])(
    "rejects the command with the model %s",
    (deviceId) => {
      expect(ok({ type: "setMonitorModel", deviceId })).toBe(false);
    },
  );
});

describe("setBattery", () => {
  const battery = { deviceInstanceId: INSTANCE_ID, well: 1, levelPercent: 50 };

  it("CP-04 accepts wells 1 to 3 with levels 0, 100 and fractions (well 3 is slot 3 of MonitorC3)", () => {
    for (const well of [1, 2, 3]) {
      for (const levelPercent of [0, 37.5, 100]) {
        expect(SetBatteryPayloadSchema.safeParse({ ...battery, well, levelPercent }).success).toBe(
          true,
        );
      }
    }
  });

  it("accepts an absent battery", () => {
    expect(ok({ type: "setBattery", ...battery, levelPercent: "absent" })).toBe(true);
  });

  it.each([
    ["well 0", { well: 0 }],
    ["well 4", { well: 4 }],
    ["a string well", { well: "1" }],
    ["a level below 0", { levelPercent: -1 }],
    ["a level above 100", { levelPercent: 101 }],
    ["a level of null", { levelPercent: null }],
    ["a missing level", { levelPercent: undefined }],
    ["another word than absent", { levelPercent: "empty" }],
    ["an invalid device instance", { deviceInstanceId: "1" }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ type: "setBattery", ...battery, ...override })).toBe(false);
  });
});

describe("setAuxPower", () => {
  const aux = { type: "setAuxPower", deviceInstanceId: INSTANCE_ID, on: true };

  it("accepts auxiliary power on and off", () => {
    expect(ok(aux)).toBe(true);
    expect(ok({ ...aux, on: false })).toBe(true);
    expect(
      SetAuxPowerPayloadSchema.safeParse({ deviceInstanceId: INSTANCE_ID, on: false }).success,
    ).toBe(true);
  });

  it.each([
    ["a missing flag", { on: undefined }],
    ["a string flag", { on: "true" }],
    ["a number flag", { on: 1 }],
    ["a missing device instance", { deviceInstanceId: undefined }],
    ["an invalid device instance", { deviceInstanceId: "dev-1" }],
    ["an extra key", { extra: 1 }],
  ])("setAuxPower rejects %s", (_label, override) => {
    expect(ok({ ...aux, ...override })).toBe(false);
  });
});

describe("setTherapyCable", () => {
  const cable = { type: "setTherapyCable", deviceInstanceId: INSTANCE_ID, connected: true };

  it("accepts a connected and a faulty cable", () => {
    expect(ok(cable)).toBe(true);
    expect(ok({ ...cable, connected: false })).toBe(true);
    expect(
      SetTherapyCablePayloadSchema.safeParse({ deviceInstanceId: INSTANCE_ID, connected: false })
        .success,
    ).toBe(true);
  });

  it.each([
    ["a missing flag", { connected: undefined }],
    ["a string flag", { connected: "false" }],
    ["null", { connected: null }],
    ["a missing device instance", { deviceInstanceId: undefined }],
    ["an invalid device instance", { deviceInstanceId: "1" }],
    ["an extra key", { extra: 1 }],
  ])("setTherapyCable rejects %s", (_label, override) => {
    expect(ok({ ...cable, ...override })).toBe(false);
  });
});

describe("run commands", () => {
  it.each(["startRun", "endRun", "restartCycle"])("%s has no fields", (type) => {
    expect(ok({ type })).toBe(true);
    expect(ok({ type, extra: 1 })).toBe(false);
    expect(ok({ type, deviceInstanceId: INSTANCE_ID })).toBe(false);
  });
});

describe("setDeviceLabel", () => {
  const command = { type: "setDeviceLabel", deviceInstanceId: INSTANCE_ID, label: "Bed 2" };

  it.each([
    [1, "a"],
    [40, "a".repeat(40)],
  ])("accepts a label of %d character(s)", (_length, label) => {
    expect(ok({ ...command, label })).toBe(true);
  });

  it.each([
    [0, ""],
    [41, "a".repeat(41)],
  ])("rejects a label of %d characters", (_length, label) => {
    expect(ok({ ...command, label })).toBe(false);
  });

  it("trims the label before it is measured", () => {
    expect(
      SetDeviceLabelPayloadSchema.parse({ deviceInstanceId: INSTANCE_ID, label: "  Bed 2  " })
        .label,
    ).toBe("Bed 2");
    expect(ok({ ...command, label: `  ${"a".repeat(40)}  ` })).toBe(true);
    expect(ok({ ...command, label: "   " })).toBe(false);
    expect(ok({ ...command, label: ` ${"a".repeat(41)} ` })).toBe(false);
  });

  it.each([
    ["a missing label", { label: undefined }],
    ["a number as label", { label: 7 }],
    ["null as label", { label: null }],
    ["a missing device instance", { deviceInstanceId: undefined }],
    ["an invalid device instance", { deviceInstanceId: "1" }],
    ["an extra key", { extra: 1 }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ ...command, ...override })).toBe(false);
  });
});

describe("removeDevice", () => {
  it("needs exactly a device instance", () => {
    expect(ok({ type: "removeDevice", deviceInstanceId: INSTANCE_ID })).toBe(true);
    expect(RemoveDevicePayloadSchema.safeParse({ deviceInstanceId: INSTANCE_ID }).success).toBe(
      true,
    );
    expect(ok({ type: "removeDevice" })).toBe(false);
    expect(ok({ type: "removeDevice", deviceInstanceId: "1" })).toBe(false);
    expect(ok({ type: "removeDevice", deviceInstanceId: INSTANCE_ID, label: "x" })).toBe(false);
  });
});

describe("AnalysisOverrideSchema", () => {
  it("is shock, noShock or auto", () => {
    expect(AnalysisOverrideSchema.options).toEqual(["shock", "noShock", "auto"]);
  });
});

describe("RP-01 RP-04 RP-05 run, analysis and hemodynamics commands", () => {
  it.each(["pauseRun", "resumeRun", "recordAnalysis"])(
    "RP-01 RP-04 accepts %s without fields and rejects a field",
    (type) => {
      expect(ok({ type })).toBe(true);
      expect(ok({ type, extra: 1 })).toBe(false);
    },
  );

  it.each(["stable", "unstable"])("RP-05 accepts setHemodynamics with the value %s", (value) => {
    expect(ok({ type: "setHemodynamics", value, transitionMs: 0 })).toBe(true);
    expect(ok({ type: "setHemodynamics", value, transitionMs: MAX_TRANSITION_MS })).toBe(true);
  });

  it.each([
    ["an unknown value", { value: "shocked", transitionMs: 0 }],
    ["a missing value", { transitionMs: 0 }],
    ["a missing transitionMs", { value: "stable" }],
    ["a negative transitionMs", { value: "stable", transitionMs: -1 }],
    ["a transitionMs above one hour", { value: "stable", transitionMs: MAX_TRANSITION_MS + 1 }],
    ["a fractional transitionMs", { value: "stable", transitionMs: 1.5 }],
    ["an extra key", { value: "stable", transitionMs: 0, presetId: "normal" }],
  ])("RP-05 rejects setHemodynamics with %s", (_label, payload) => {
    expect(SetHemodynamicsPayloadSchema.safeParse(payload).success).toBe(false);
    expect(ok({ type: "setHemodynamics", ...payload })).toBe(false);
  });
});
