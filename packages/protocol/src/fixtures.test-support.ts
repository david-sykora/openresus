import { monitorL15FactoryProfile } from "./devices/index.js";
import { NO_ECG_PATHOLOGY } from "./ecg-pathology.js";

import type { AttachmentsSchema, FlagsSchema, PacingResponseSchema } from "./attachments.js";
import type { DeviceActionSchema } from "./device-action.js";
import type { AnyDeviceCommandSchema } from "./device-command.js";
import type { InstructorCommandSchema } from "./instructor-command.js";
import type { PatientRhythmSchema } from "./patient-rhythm.js";
import type { PatientSnapshotSchema } from "./patient-snapshot.js";
import type { VitalsSchema } from "./vitals.js";
import type { z } from "zod";

/**
 * Test fixtures: plain data as it arrives on the wire (schema input). Every
 * function returns a fresh object so tests never share mutable state. These
 * helpers are not exported from the package entry.
 */

/** A realistic perfusing sinus rhythm as the server would publish it. */
export function sinusRhythmInput(): z.input<typeof PatientRhythmSchema> {
  return {
    id: "sinus",
    category: "perfusing",
    generator: {
      id: "beat-template",
      params: { variability: 0.03, ectopy: false, template: "normal" },
    },
    rateBpm: 80,
    amplitudeMv: 1,
    seed: 1_234_567_890,
    startedAtMs: 12_000,
    shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 80, qrsMs: 90, pulseless: false },
  };
}

/** Realistic vitals of a resting adult with an arterial line on channel 1. */
export function vitalsInput(): z.input<typeof VitalsSchema> {
  return {
    hr: 80,
    spo2: 98,
    systolic: 120,
    diastolic: 80,
    mean: 93,
    etco2: 38,
    rr: 16,
    temperatureC: 36.8,
    perfusionIndex: 4.5,
    cohb: 1,
    methb: 0.5,
  };
}

/** A monitored patient: therapy pads, pulse oximeter probe and a 5-wire cable with one electrode off. */
export function attachmentsInput(): z.input<typeof AttachmentsSchema> {
  return {
    pads: true,
    spo2Probe: true,
    nibpCuff: false,
    co2Line: true,
    tempProbe: false,
    ecgLeads: { set: "limb5", off: ["LL"] },
  };
}

/** Flags of a patient without CPR, motion or noise and with a pulse. */
export function flagsInput(): z.input<typeof FlagsSchema> {
  return {
    cprInProgress: false,
    cprQuality: 0,
    motion: false,
    ecgNoise: false,
    forceMeasurable: false,
    pulsePresent: true,
    pacingCaptured: false,
  };
}

/** Pacing response of a patient who captures at 70 mA and has 90/55 mmHg and 94 % while paced. */
export function pacingResponseInput(): z.input<typeof PacingResponseSchema> {
  return {
    captureThresholdMa: 70,
    mechanicalCapture: true,
    pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
  };
}

/** A realistic snapshot of a monitored patient in sinus rhythm, 12.5 s into the session. */
export function snapshotInput(): z.input<typeof PatientSnapshotSchema> {
  return {
    seq: 42,
    sessionTimeMs: 12_500,
    rhythm: sinusRhythmInput(),
    vitals: vitalsInput(),
    attachments: attachmentsInput(),
    flags: flagsInput(),
    pacingResponse: pacingResponseInput(),
    ecgPathology: NO_ECG_PATHOLOGY,
    respiration: { seed: 987_654_321, startedAtMs: 4_000 },
    hemodynamics: null,
  };
}

/** One realistic device action of every v1 type (schema input). */
export function deviceActionInputs(): readonly z.input<typeof DeviceActionSchema>[] {
  return [
    { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at: 61_000 },
    {
      type: "pacingChanged",
      on: true,
      rateBpm: 70,
      currentMa: 80,
      mode: "demand",
      paused: false,
      at: 62_000,
    },
    { type: "syncChanged", on: true, at: 62_500 },
    { type: "analysisStarted", at: 62_800 },
    { type: "analysisDecided", decision: "shock", at: 63_000 },
    { type: "nibpMeasured", systolic: 118, diastolic: 76, mean: 90, at: 64_000 },
    { type: "nibpFailed", kind: "weakPulse", at: 64_500 },
    {
      type: "twelveLeadAcquired",
      reportId: "423e4567-e89b-42d3-a456-426614174003",
      at: 65_000,
      windowStartMs: 52_000,
      ageYears: 54,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    },
    { type: "reportTransmitted", reportKind: "twelveLead", site: "Site 1", at: 66_000 },
    { type: "eventMarked", eventKey: "oxygen", at: 67_000 },
    { type: "cprMetronome", on: true, ratio: "30:2", at: 68_000 },
    { type: "powerChanged", on: true, at: 1_000 },
  ];
}

/** One realistic device command of every type (schema input). */
export function deviceCommandInputs(): readonly z.input<typeof AnyDeviceCommandSchema>[] {
  return [
    { type: "setBattery", well: 2, levelPercent: 15 },
    { type: "setAuxPower", on: true },
    { type: "setTherapyCable", connected: false },
    { type: "setNextAnalysisOverride", decision: "shock" },
    { type: "setNextNibpFailure", kind: "motion" },
    { type: "failNibpNow", kind: "airLeak" },
    { type: "applySetupProfile", profileId: "aed-training", profile: monitorL15FactoryProfile },
  ];
}

/** One valid command of each of the run record commands (manual entries, corrections, checklist marks). */
function runRecordCommandInputs(): readonly z.input<typeof InstructorCommandSchema>[] {
  return [
    { type: "recordEvent", catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" },
    { type: "amendEvent", targetSeq: 7, occurredAtMs: 61_000, doseText: "0,5 mg" },
    { type: "retractEvent", targetSeq: 7 },
    { type: "annotateEvent", targetSeq: 9, text: "Given after the second shock" },
    { type: "markCriterion", criterionId: "head-tilt", mark: "met", atMs: 15_000 },
    { type: "setCategoryNote", categoryId: "airway", text: "Slow to start" },
  ];
}

/** One valid command of each of the commands that change the patient; `setAttachment` has one per variant. */
function patientCommandInputs(): readonly z.input<typeof InstructorCommandSchema>[] {
  return [
    { type: "setRhythm", rhythmId: "ventricular-fibrillation", rateBpm: 300, amplitudeMv: 0.5 },
    {
      type: "setVitals",
      vitals: { hr: 0, spo2: 70, systolic: 0, diastolic: 0, etco2: 12 },
      transitionMs: 5_000,
    },
    { type: "applyPreset", presetId: "rosc", transitionMs: 0 },
    { type: "setHemodynamics", value: "unstable", transitionMs: 5_000 },
    { type: "setAttachment", attachment: "pads", value: true },
    {
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "twelveLead", off: ["V4", "V5"] },
    },
    { type: "setFlags", flags: { cprInProgress: true, motion: false } },
    {
      type: "setPacingResponse",
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
    { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 4.5, stage: "acute" },
  ];
}

/** One valid command of each of the scenario commands. */
function scenarioCommandInputs(): readonly z.input<typeof InstructorCommandSchema>[] {
  return [
    { type: "selectScenario", scenarioId: "als-adult" },
    { type: "confirmTransition" },
    { type: "rejectTransition" },
    { type: "fireTransition", transitionIndex: 1 },
    { type: "goToPhase", phaseId: "rosc" },
    { type: "setTransitionMode", mode: "ask" },
    { type: "endScenario" },
    { type: "setPatientFromPhase" },
  ];
}

/** One realistic instructor command of every v1 type; `setAttachment` has one per variant (schema input). */
export function instructorCommandInputs(): readonly z.input<typeof InstructorCommandSchema>[] {
  return [
    ...patientCommandInputs(),
    ...scenarioCommandInputs(),
    { type: "setNextAnalysisOverride", decision: "noShock" },
    { type: "setNextShockOutcome", outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 } },
    {
      type: "setNextNibpFailure",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      kind: "timeOut",
    },
    {
      type: "failNibpNow",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      kind: "overpressure",
    },
    {
      type: "setDeviceSetupProfile",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      profileId: "ems-default",
    },
    { type: "setDefaultSetupProfile", deviceId: "monitor-l15", profileId: "ems-default" },
    {
      type: "setBattery",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      well: 2,
      levelPercent: 15,
    },
    {
      type: "setAuxPower",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      on: true,
    },
    {
      type: "setTherapyCable",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      connected: false,
    },
    { type: "startRun" },
    { type: "endRun" },
    { type: "restartCycle" },
    { type: "pauseRun" },
    { type: "resumeRun" },
    { type: "recordAnalysis" },
    {
      type: "setDeviceLabel",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      label: "Bed 2",
    },
    { type: "removeDevice", deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001" },
    ...runRecordCommandInputs(),
    { type: "endSession" },
  ];
}
