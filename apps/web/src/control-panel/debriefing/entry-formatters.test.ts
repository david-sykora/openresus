import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import {
  ECG_PATHOLOGY_PRESETS,
  EVENT_LOG_ENTRY_TYPES,
  EcgPathologyPresetSchema,
  EcgPathologyStageSchema,
  EventLogEntrySchema,
  NO_ECG_PATHOLOGY,
} from "@openresus/protocol";
import type { EventLogEntryType } from "@openresus/protocol";
import { foldTimeline } from "@openresus/timeline";
import type { TimelineItem } from "@openresus/timeline";

import { TEST_DEVICE_INSTANCE_ID, testSnapshot } from "../../session/fixtures.test-support.js";
import { ABCDE_TEST_CHECKLIST } from "../checklist/abcde-test-checklist.test-support.js";
import { scenarioChecklist } from "../checklist/scenario-checklist.js";
import { ENTRY_FORMATTERS, formatEntry } from "./entry-formatters.js";

import type { FoldedAwayType, FormatContext } from "./formatter-support.js";

const AT = 5000;

/** The entry types folded away from the chronological list: the corrections and the category notes. */
const FOLDED_AWAY: readonly EventLogEntryType[] = [
  "amendEvent",
  "retractEvent",
  "annotateEvent",
  "setCategoryNote",
] satisfies readonly FoldedAwayType[];

/** Whether an entry type is a row of the chronological list. */
function isRowType(type: EventLogEntryType): boolean {
  return !FOLDED_AWAY.includes(type);
}

/** A format context whose session checklist is the ABCDE test checklist. */
function contextOf(locale: "en" | "cs" | "uk"): FormatContext {
  return {
    t: createTranslator({ locale, catalogues }).t,
    locale,
    startedAtMs: 0,
    devices: [],
    modelNameOf: (deviceId) =>
      deviceId === "monitor-c3"
        ? "MonitorC3"
        : deviceId === "monitor-d3"
          ? "MonitorD3"
          : "MonitorL15",
    checklist: ABCDE_TEST_CHECKLIST,
  };
}

function itemOf(type: string, payload: Readonly<Record<string, unknown>>): TimelineItem {
  const entry = EventLogEntrySchema.parse({
    seq: 1,
    type,
    payload,
    sessionTimeMs: AT,
    source: "instructor",
  });
  const [item] = foldTimeline([entry]);
  if (item === undefined) {
    throw new Error(`${type} is not an item of the timeline`);
  }
  return item;
}

const DEVICE = TEST_DEVICE_INSTANCE_ID;
const VITALS = { hr: 80 };
const TWELVE_LEAD = {
  reportId: "423e4567-e89b-42d3-a456-426614174003",
  at: AT,
  windowStartMs: 0,
  ageYears: 50,
  ageDefaulted: true,
  sex: "male",
  sexDefaulted: true,
};

/** One example entry of every type that is a row, with the English text it gets. */
const EXAMPLES: readonly (readonly [
  EventLogEntryType,
  Readonly<Record<string, unknown>>,
  string,
])[] = [
  ["sessionStarted", {}, "Training started"],
  ["sessionEnded", {}, "Training ended"],
  ["endSession", {}, "Training ended by the instructor"],
  [
    "defibrillate",
    { energyJ: 200, synchronized: false, shockNumber: 2, at: AT },
    "Shock 2 · 200 J",
  ],
  [
    "defibrillate",
    { energyJ: 100, synchronized: true, shockNumber: 1, at: AT },
    "Synchronised shock 1 · 100 J",
  ],
  [
    "pacingChanged",
    { on: true, rateBpm: 70, currentMa: 50, mode: "demand", paused: false, at: AT },
    "Pacing on · 70/min · 50 mA",
  ],
  [
    "pacingChanged",
    { on: false, rateBpm: 70, currentMa: 50, mode: "demand", paused: false, at: AT },
    "Pacing off",
  ],
  ["analysisDecided", { decision: "shock", at: AT }, "Analysis: shock advised"],
  ["analysisDecided", { decision: "noShock", at: AT }, "Analysis: no shock advised"],
  ["nibpMeasured", { systolic: 120, diastolic: 80, mean: 93, at: AT }, "NIBP 120/80 (93)"],
  ["nibpFailed", { kind: "weakPulse", at: AT }, "NIBP failed: Weak pulse"],
  ["nibpFailed", { kind: "motion", at: AT }, "NIBP failed: Motion"],
  ["nibpFailed", { kind: "timeOut", at: AT }, "NIBP failed: Time out"],
  ["nibpFailed", { kind: "overpressure", at: AT }, "NIBP failed: Overpressure"],
  ["nibpFailed", { kind: "airLeak", at: AT }, "NIBP failed: Air leak"],
  ["syncChanged", { on: true, at: AT }, "Sync on"],
  ["syncChanged", { on: false, at: AT }, "Sync off"],
  ["analysisStarted", { at: AT }, "Analysis started"],
  [
    "pacingCaptureChanged",
    { deviceInstanceId: DEVICE, captured: true, mechanical: true },
    "Mechanical capture",
  ],
  [
    "pacingCaptureChanged",
    { deviceInstanceId: DEVICE, captured: true, mechanical: false },
    "Electrical capture",
  ],
  [
    "pacingCaptureChanged",
    { deviceInstanceId: DEVICE, captured: false, mechanical: false },
    "Capture lost",
  ],
  [
    "setNextNibpFailure",
    { deviceInstanceId: DEVICE, kind: "timeOut" },
    "Next NIBP fails: Time out",
  ],
  ["setNextNibpFailure", { deviceInstanceId: DEVICE, kind: null }, "Next NIBP: failure cleared"],
  ["failNibpNow", { deviceInstanceId: DEVICE, kind: "airLeak" }, "Fail NIBP now: Air leak"],
  ["twelveLeadAcquired", TWELVE_LEAD, "12-lead ECG recorded"],
  [
    "reportTransmitted",
    { reportKind: "twelveLead", site: "Station 1", at: AT },
    "12-lead ECG sent: device → Station 1",
  ],
  ["eventMarked", { eventKey: "drug.given", at: AT }, "Device event: drug.given"],
  ["cprMetronome", { on: true, ratio: "30:2", at: AT }, "CPR metronome on · 30:2"],
  ["cprMetronome", { on: false, ratio: "30:2", at: AT }, "CPR metronome off"],
  ["cprMetronome", { on: true, continuous: true, at: AT }, "CPR metronome on · continuous"],
  [
    "cprMetronome",
    { on: true, continuous: true, patient: "child", at: AT },
    "CPR metronome on · continuous, child",
  ],
  [
    "cprMetronome",
    { on: true, ratio: "15:2", patient: "child", at: AT },
    "CPR metronome on · 15:2, child",
  ],
  [
    "cprMetronome",
    { on: true, ratio: "30:2", patient: "adult", at: AT },
    "CPR metronome on · 30:2",
  ],
  ["cprMetronome", { on: false, at: AT }, "CPR metronome off"],
  ["powerChanged", { on: true, at: AT }, "Device switched on"],
  ["powerChanged", { on: false, at: AT }, "Device switched off"],
  ["setRhythm", { rhythmId: "vf-coarse" }, "Rhythm: Ventricular fibrillation (coarse)"],
  ["setRhythm", { rhythmId: "unknown-rhythm" }, "Rhythm: unknown-rhythm"],
  ["setVitals", { vitals: VITALS, transitionMs: 0 }, "Vital signs changed"],
  [
    "applyPreset",
    { presetId: "rosc", transitionMs: 0 },
    "Preset: Return of spontaneous circulation",
  ],
  ["applyPreset", { presetId: "other-preset", transitionMs: 0 }, "Preset: other-preset"],
  [
    "applyPreset",
    { presetId: "normal", transitionMs: 0, vitalsOnly: true },
    "Stable (vitals of the normal state)",
  ],
  [
    "applyPreset",
    { presetId: "rosc", transitionMs: 30_000, vitalsOnly: true },
    "Unstable (vitals of ROSC)",
  ],
  [
    "applyPreset",
    { presetId: "other-preset", transitionMs: 0, vitalsOnly: true },
    "Preset: other-preset",
  ],
  ["setAttachment", { attachment: "pads", value: true }, "Attached: Therapy electrodes"],
  ["setAttachment", { attachment: "spo2Probe", value: false }, "Removed: SpO2 probe"],
  ["setAttachment", { attachment: "nibpCuff", value: true }, "Attached: NIBP cuff"],
  ["setAttachment", { attachment: "co2Line", value: true }, "Attached: Sampling line"],
  ["setAttachment", { attachment: "tempProbe", value: true }, "Attached: Temperature probe"],
  [
    "setAttachment",
    { attachment: "ecgLeads", value: { set: "limb3", off: [] } },
    "ECG leads changed",
  ],
  ["setFlags", { flags: { cprInProgress: true } }, "CPR started"],
  ["setFlags", { flags: { cprInProgress: false } }, "CPR stopped"],
  ["setFlags", { flags: { motion: true } }, "Patient flags changed"],
  ["setFlags", { flags: { forceMeasurable: true } }, "Forced SpO2 and NIBP measurement on"],
  ["setFlags", { flags: { forceMeasurable: false } }, "Forced SpO2 and NIBP measurement off"],
  [
    "setPacingResponse",
    {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
    "Pacing response: threshold 70 mA, mechanical capture yes, BP 90/55, SpO2 94 %",
  ],
  ["setPacingResponse", { captureThresholdMa: 120 }, "Pacing response: threshold 120 mA"],
  ["setPacingResponse", { mechanicalCapture: false }, "Pacing response: mechanical capture no"],
  [
    "setPacingResponse",
    { pacedVitals: { systolic: 80, diastolic: 40, spo2: 90 } },
    "Pacing response: BP 80/40, SpO2 90 %",
  ],
  [
    "setEcgPathology",
    { preset: "stemiProximalLad", stMm: 4.5, stage: "acute" },
    "Ischemia: STEMI anterior, proximal LAD, 4.5 mm, acute",
  ],
  ["setEcgPathology", { preset: "deWinter", stMm: 2, stage: null }, "Ischemia: de Winter, 2.0 mm"],
  ["setEcgPathology", { preset: "wellensA", stMm: null, stage: null }, "Ischemia: Wellens A"],
  ["setEcgPathology", { preset: "none", stMm: null, stage: null }, "Ischemia: none"],
  [
    "scenarioImported",
    {
      scenarioId: "import-1a2b3c4d",
      fileName: "moje-scenare.yaml",
      sha256: "a".repeat(64),
      languages: ["cs"],
      warnings: [],
      definition: { id: "import-1a2b3c4d" },
    },
    "Scenario imported from file moje-scenare.yaml",
  ],
  [
    "scenarioSelected",
    { scenarioId: "als-adult", checklistId: "scenario:als-adult:v2", scenarioMs: 0 },
    "Scenario selected: als-adult",
  ],
  [
    "scenarioPhaseEntered",
    { fromPhaseId: null, toPhaseId: "vf-first-cycle", cause: "start", scenarioMs: 0 },
    "Scenario: phase vf-first-cycle begins",
  ],
  [
    "scenarioPhaseEntered",
    { fromPhaseId: "vf-first-cycle", toPhaseId: "rosc", cause: "auto", scenarioMs: 5 },
    "Scenario: phase rosc (automatically)",
  ],
  [
    "scenarioPhaseEntered",
    { fromPhaseId: "vf-first-cycle", toPhaseId: "rosc", cause: "confirmed", scenarioMs: 5 },
    "Scenario: phase rosc (confirmed by the instructor)",
  ],
  [
    "scenarioPhaseEntered",
    { fromPhaseId: "vf-first-cycle", toPhaseId: "rosc", cause: "forced", scenarioMs: 5 },
    "Scenario: phase rosc (forced by the instructor)",
  ],
  [
    "scenarioPhaseEntered",
    { fromPhaseId: "rosc", toPhaseId: "vf-first-cycle", cause: "jump", scenarioMs: 5 },
    "Scenario: phase vf-first-cycle (jump by the instructor)",
  ],
  [
    "scenarioTransitionProposed",
    {
      transitionIndex: 0,
      source: "time",
      reason: { en: "2:00 passed in the phase" },
      mode: "auto",
      scenarioMs: 1,
    },
    "Scenario moves to the next phase: 2:00 passed in the phase",
  ],
  [
    "scenarioTransitionProposed",
    {
      transitionIndex: 0,
      source: "task",
      reason: { en: "tasks of the phase done (2/2)" },
      mode: "ask",
      scenarioMs: 1,
    },
    "Scenario proposes a transition: tasks of the phase done (2/2)",
  ],
  [
    "scenarioTransitionDismissed",
    { transitionIndex: 0, cause: "cancelled", scenarioMs: 2 },
    "Transition cancelled",
  ],
  [
    "scenarioTransitionDismissed",
    { transitionIndex: 0, cause: "rejected", scenarioMs: 2 },
    "Transition rejected",
  ],
  [
    "scenarioTransitionDismissed",
    { transitionIndex: 0, cause: "replaced", scenarioMs: 2 },
    "Transition replaced by another",
  ],
  ["scenarioModeChanged", { mode: "auto", scenarioMs: 3 }, "Scenario: transitions automatic"],
  ["scenarioModeChanged", { mode: "ask", scenarioMs: 3 }, "Scenario: transitions on confirmation"],
  [
    "scenarioPatientOverridden",
    { command: "setRhythm", scenarioMs: 4 },
    "Scenario: patient changed by hand",
  ],
  ["scenarioPatientReapplied", { scenarioMs: 5 }, "Scenario: patient set from the phase"],
  ["scenarioEnded", { cause: "finished", scenarioMs: 6 }, "Scenario finished"],
  ["scenarioEnded", { cause: "stopped", scenarioMs: 6 }, "Scenario ended by the instructor"],
  ["setNextAnalysisOverride", { decision: "shock" }, "Next analysis: shock"],
  ["setNextAnalysisOverride", { decision: "noShock" }, "Next analysis: no shock"],
  ["setNextAnalysisOverride", { decision: "auto" }, "Next analysis: by the rhythm"],
  [
    "setNextShockOutcome",
    { outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 } },
    "After the next shock: Sinus rhythm 80/min",
  ],
  [
    "setNextShockOutcome",
    { outcome: { kind: "rhythm", rhythmId: "asystole" } },
    "After the next shock: Asystole",
  ],
  [
    "setNextShockOutcome",
    { outcome: { kind: "preset", presetId: "rosc" } },
    "After the next shock: Return of spontaneous circulation",
  ],
  ["setNextShockOutcome", { outcome: { kind: "unchanged" } }, "After the next shock: no change"],
  ["setNextShockOutcome", { outcome: null }, "After the next shock: cancelled"],
  [
    "shockOutcomeApplied",
    { shockSeq: 1, outcome: { kind: "preset", presetId: "rosc" }, via: "preset" },
    "After the shock: Return of spontaneous circulation",
  ],
  [
    "setDeviceSetupProfile",
    { deviceInstanceId: DEVICE, profileId: "als-training" },
    "Setup profile of a device: als-training",
  ],
  [
    "setDefaultSetupProfile",
    { deviceId: "monitor-l15", profileId: "aed-training" },
    "Default setup profile: aed-training",
  ],
  ["setBattery", { deviceInstanceId: DEVICE, well: 1, levelPercent: 80 }, "Battery 1: 80 %"],
  [
    "setBattery",
    { deviceInstanceId: DEVICE, well: 2, levelPercent: "absent" },
    "Battery 2: removed",
  ],
  ["setAuxPower", { deviceInstanceId: DEVICE, on: true }, "Mains power connected"],
  ["runPaused", {}, "Run paused"],
  ["runResumed", {}, "Run resumed"],
  ["rhythmAnalysed", { source: "device" }, "Rhythm analysed by the monitor"],
  ["rhythmAnalysed", { source: "instructor" }, "Rhythm analysis recorded"],
  ["hemodynamicsChanged", { value: "stable" }, "Hemodynamics: stable"],
  ["hemodynamicsChanged", { value: "unstable" }, "Hemodynamics: unstable"],
  ["setAuxPower", { deviceInstanceId: DEVICE, on: false }, "Mains power disconnected"],
  ["setTherapyCable", { deviceInstanceId: DEVICE, connected: true }, "Therapy cable connected"],
  ["setTherapyCable", { deviceInstanceId: DEVICE, connected: false }, "Therapy cable faulty"],
  ["setDeviceLabel", { deviceInstanceId: DEVICE, label: "Ward 3" }, "Device named: Ward 3"],
  ["removeDevice", { deviceInstanceId: DEVICE }, "Device removed"],
  ["startRun", {}, "Run started"],
  ["endRun", {}, "Run ended"],
  ["restartCycle", {}, "New 2-minute cycle"],
  [
    "recordEvent",
    { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" },
    "Adrenaline 1 mg i.v.",
  ],
  ["recordEvent", { text: "Leader did not assign roles" }, "Leader did not assign roles"],
  ["selectChecklist", { checklistId: "scenario:test-abcde:v1" }, "Checklist: Adult ALS (ABCDE)"],
  ["selectChecklist", { checklistId: null }, "No checklist selected"],
  [
    "selectChecklist",
    { checklistId: "scenario:other-list:v1" },
    "Checklist: scenario:other-list:v1",
  ],
  ["markCriterion", { criterionId: "pulse-check", mark: "met" }, "Pulse check: met"],
  ["markCriterion", { criterionId: "pulse-check", mark: "notMet" }, "Pulse check: not met"],
  ["markCriterion", { criterionId: "pulse-check", mark: "clear" }, "Pulse check: mark taken back"],
];

describe("entry formatters", () => {
  it("DB-04 has a formatter for every entry type that is a row", () => {
    const rowTypes = EVENT_LOG_ENTRY_TYPES.filter(isRowType);
    expect(rowTypes.length).toBeGreaterThan(30);
    for (const type of rowTypes) {
      expect(Object.hasOwn(ENTRY_FORMATTERS, type), `no formatter for ${type}`).toBe(true);
    }
  });

  it("DB-04 has no formatter for the corrections and the category notes", () => {
    const folded = EVENT_LOG_ENTRY_TYPES.filter((type) => !isRowType(type));
    expect(folded).toEqual(["amendEvent", "retractEvent", "annotateEvent", "setCategoryNote"]);
    for (const type of folded) {
      expect(Object.hasOwn(ENTRY_FORMATTERS, type)).toBe(false);
    }
  });

  it("DB-04 has an example for every entry type that is a row", () => {
    const covered = new Set(EXAMPLES.map(([type]) => type));
    for (const type of EVENT_LOG_ENTRY_TYPES.filter(isRowType)) {
      expect(covered.has(type), `no example for ${type}`).toBe(true);
    }
  });

  it.each(EXAMPLES)("DB-04 formats %s %j in English", (type, payload, expected) => {
    expect(formatEntry(contextOf("en"), itemOf(type, payload))).toBe(expected);
  });

  it.each(EXAMPLES)("DB-04 formats %s %j in Czech with no placeholder left", (type, payload) => {
    const text = formatEntry(contextOf("cs"), itemOf(type, payload));
    expect(text.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/[{}]/u);
  });

  it.each([
    ["setFlags", { flags: { forceMeasurable: true } }, "Vynucené měření SpO2 a TK zapnuto"],
    ["setFlags", { flags: { forceMeasurable: false } }, "Vynucené měření SpO2 a TK vypnuto"],
    [
      "applyPreset",
      { presetId: "normal", transitionMs: 0, vitalsOnly: true },
      "Stabilní (vitály normálního stavu)",
    ],
    [
      "applyPreset",
      { presetId: "rosc", transitionMs: 0, vitalsOnly: true },
      "Nestabilní (vitály ROSC)",
    ],
  ] as const)("RP-03 formats %s %j in Czech as %s", (type, payload, expected) => {
    expect(formatEntry(contextOf("cs"), itemOf(type, payload))).toBe(expected);
  });

  it("CC-14 formats the metronome pattern in Czech", () => {
    const pattern = (payload: Readonly<Record<string, unknown>>): string =>
      formatEntry(contextOf("cs"), itemOf("cprMetronome", { on: true, at: AT, ...payload }));
    expect(pattern({ continuous: true })).toBe("Metronom KPR zapnut · nepřetržitě");
    expect(pattern({ ratio: "15:2", patient: "child" })).toBe("Metronom KPR zapnut · 15:2, dítě");
  });

  it("names the shock by its number when the context knows the shocks", () => {
    const item = itemOf("shockOutcomeApplied", {
      shockSeq: 7,
      outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 },
      via: "preset",
    });
    const known = (locale: "en" | "cs"): FormatContext => ({
      ...contextOf(locale),
      shockNumberOf: (shockSeq) => (shockSeq === 7 ? 3 : undefined),
    });

    expect(formatEntry(known("en"), item)).toBe("After shock 3: Sinus rhythm 80/min");
    expect(formatEntry(known("cs"), item)).toBe("Po výboji č. 3: Sinusový rytmus 80/min");
    expect(formatEntry(contextOf("cs"), item)).toBe("Po výboji: Sinusový rytmus 80/min");
  });

  it("formats the arming and the cancelling in Czech", () => {
    expect(
      formatEntry(
        contextOf("cs"),
        itemOf("setNextShockOutcome", { outcome: { kind: "preset", presetId: "rosc" } }),
      ),
    ).toBe("Po dalším výboji: Obnovení spontánního oběhu");
    expect(formatEntry(contextOf("cs"), itemOf("setNextShockOutcome", { outcome: null }))).toBe(
      "Po dalším výboji: zrušeno",
    );
  });

  it.each([
    [
      { preset: "stemiProximalLad", stMm: 4.5, stage: "acute" },
      "Ischemie: STEMI přední, proximální LAD, 4,5 mm, akutní",
    ],
    [
      { preset: "stemiInferiorRcaRv", stMm: 10, stage: "evolved" },
      "Ischemie: STEMI spodní s pravou komorou, proximální RCA, 10,0 mm, vyvinuté (Q, inverze T)",
    ],
    [
      { preset: "stemiHighLateral", stMm: 0.5, stage: "reperfused" },
      "Ischemie: STEMI vysoký laterální (D1), 0,5 mm, reperfundované",
    ],
    [{ preset: "deWinter", stMm: 2, stage: null }, "Ischemie: de Winter, 2,0 mm"],
    [
      { preset: "diffuseSubendocardial", stMm: 2.5, stage: null },
      "Ischemie: difuzní subendokardiální ischemie (elevace aVR), 2,5 mm",
    ],
    [{ preset: "wellensB", stMm: null, stage: null }, "Ischemie: Wellens B"],
    [{ preset: "hyperacuteT", stMm: null, stage: null }, "Ischemie: Hyperakutní T"],
    [{ preset: "none", stMm: null, stage: null }, "Ischemie: bez ischemie"],
  ])("formats the pathology %j in Czech as %s", (payload, expected) => {
    expect(formatEntry(contextOf("cs"), itemOf("setEcgPathology", payload))).toBe(expected);
  });

  it.each([
    [
      { preset: "stemiAnteroseptal", stMm: 3.5, stage: "hyperacute" },
      "STEMI anteroseptal, 3.5 mm, hyperacute",
    ],
    [
      { preset: "stemiPosterior", stMm: 2, stage: "old" },
      "STEMI isolated posterior, 2.0 mm, old (Q only)",
    ],
    [{ preset: "nsteInferior", stMm: 1, stage: null }, "NSTE inferior, 1.0 mm"],
    [{ preset: "nsteLateral", stMm: 2, stage: null }, "NSTE lateral, 2.0 mm"],
    [{ preset: "hyperacuteT", stMm: null, stage: null }, "Hyperacute T waves"],
  ])("formats the pathology %j in English as %s", (payload, pattern) => {
    expect(formatEntry(contextOf("en"), itemOf("setEcgPathology", payload))).toBe(
      `Ischemia: ${pattern}`,
    );
  });

  it.each(["en", "cs"] as const)(
    "names every preset and stage in %s with its default value and no key or placeholder left",
    (locale) => {
      const presets = [
        { preset: "none", stMm: null, stage: null },
        ...Object.entries(ECG_PATHOLOGY_PRESETS).map(([preset, info]) => ({
          preset,
          stMm: info.st?.defaultMm ?? null,
          stage: info.group === "stemi" ? "acute" : null,
        })),
      ];
      expect(presets).toHaveLength(EcgPathologyPresetSchema.options.length);
      for (const payload of presets) {
        const text = formatEntry(contextOf(locale), itemOf("setEcgPathology", payload));
        expect(text).not.toMatch(/[{}]|controlPanel/u);
      }
      for (const stage of EcgPathologyStageSchema.options) {
        const text = formatEntry(
          contextOf(locale),
          itemOf("setEcgPathology", { preset: "stemiAnteroseptal", stMm: 3.5, stage }),
        );
        expect(text).not.toMatch(/[{}]|controlPanel/u);
      }
    },
  );

  it("the snapshot fixture of the web app carries NO_ECG_PATHOLOGY", () => {
    expect(testSnapshot(1).ecgPathology).toEqual(NO_ECG_PATHOLOGY);
  });

  it("PM-06 formats the pacing response in Czech and lists only the fields that were sent", () => {
    const whole = itemOf("setPacingResponse", {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    });

    expect(formatEntry(contextOf("cs"), whole)).toBe(
      "Odezva na stimulaci: práh 70 mA, mechanický záchyt ano, TK 90/55, SpO2 94 %",
    );
    expect(
      formatEntry(contextOf("cs"), itemOf("setPacingResponse", { mechanicalCapture: false })),
    ).toBe("Odezva na stimulaci: mechanický záchyt ne");
    expect(
      formatEntry(contextOf("cs"), itemOf("setPacingResponse", { captureThresholdMa: 0 })),
    ).toBe("Odezva na stimulaci: práh 0 mA");
  });

  it.each([
    ["nibpMeasured", { systolic: 120, diastolic: 80, mean: 93, at: AT }, "NIBP 120/80 (93)"],
    ["nibpFailed", { kind: "weakPulse", at: AT }, "NIBP selhalo: Slabý pulz"],
    ["nibpFailed", { kind: "motion", at: AT }, "NIBP selhalo: Pohyb"],
    ["nibpFailed", { kind: "timeOut", at: AT }, "NIBP selhalo: Časový limit"],
    ["nibpFailed", { kind: "overpressure", at: AT }, "NIBP selhalo: Přetlak"],
    ["nibpFailed", { kind: "airLeak", at: AT }, "NIBP selhalo: Únik vzduchu"],
    ["syncChanged", { on: true, at: AT }, "Sync zapnut"],
    ["syncChanged", { on: false, at: AT }, "Sync vypnut"],
    ["analysisStarted", { at: AT }, "Analýza zahájena"],
    [
      "pacingCaptureChanged",
      { deviceInstanceId: DEVICE, captured: true, mechanical: true },
      "Zachycení mechanické",
    ],
    [
      "pacingCaptureChanged",
      { deviceInstanceId: DEVICE, captured: true, mechanical: false },
      "Zachycení elektrické",
    ],
    [
      "pacingCaptureChanged",
      { deviceInstanceId: DEVICE, captured: false, mechanical: false },
      "Zachycení ztraceno",
    ],
    [
      "setNextNibpFailure",
      { deviceInstanceId: DEVICE, kind: "overpressure" },
      "Příští NIBP selže: Přetlak",
    ],
    [
      "setNextNibpFailure",
      { deviceInstanceId: DEVICE, kind: null },
      "Příští NIBP: selhání zrušeno",
    ],
    ["failNibpNow", { deviceInstanceId: DEVICE, kind: "motion" }, "NIBP selhat teď: Pohyb"],
  ] as const)("PR-01 PR-02 PR-04 formats %s %j in Czech as %s", (type, payload, expected) => {
    expect(formatEntry(contextOf("cs"), itemOf(type, payload))).toBe(expected);
  });

  it("DB-04 gives no text for an item of a type that is not a row", () => {
    const amendment = EventLogEntrySchema.parse({
      seq: 2,
      type: "setCategoryNote",
      payload: { categoryId: "airway", text: "x" },
      sessionTimeMs: AT,
      source: "instructor",
    });
    const item = { ...itemOf("startRun", {}), entry: amendment };
    expect(formatEntry(contextOf("en"), item)).toBe("");
  });
});

describe("SV-04 the titles in the scenario rows and the names of the tasks", () => {
  it("DB-04 names the scenario and the phase by the titles the server wrote into the entries", () => {
    const context = contextOf("en");
    expect(
      formatEntry(
        context,
        itemOf("scenarioSelected", {
          scenarioId: "als-adult",
          checklistId: "scenario:als-adult:v2",
          title: { en: "ALS adult" },
          scenarioMs: 0,
        }),
      ),
    ).toBe("Scenario selected: ALS adult");
    expect(
      formatEntry(
        context,
        itemOf("scenarioPhaseEntered", {
          fromPhaseId: null,
          toPhaseId: "vf-first-cycle",
          toTitle: { en: "VF – cycle 1" },
          cause: "start",
          scenarioMs: 0,
        }),
      ),
    ).toBe("Scenario: phase VF – cycle 1 begins");
    expect(
      formatEntry(
        context,
        itemOf("scenarioPhaseEntered", {
          fromPhaseId: "vf-first-cycle",
          toPhaseId: "rosc",
          toTitle: { en: "ROSC" },
          cause: "auto",
          scenarioMs: 5,
        }),
      ),
    ).toBe("Scenario: phase ROSC (automatically)");
  });

  it("SV-01 names a marked task by its label in the checklist of the scenario, not by its id", () => {
    const checklist = scenarioChecklist("scenario:als-adult:v2");
    const item = itemOf("markCriterion", { criterionId: "start-cpr", mark: "met" });
    expect(formatEntry({ ...contextOf("cs"), checklist }, item)).toBe(
      "Zahájit stlačování hrudníku a ventilaci 30:2: splněno",
    );
    expect(formatEntry({ ...contextOf("en"), checklist }, item)).toBe(
      "Start chest compressions and ventilation 30:2: met",
    );
  });

  it("SV-01 names a mark by the label of the checklist of the session and an unknown one by its id", () => {
    const checklist = scenarioChecklist("scenario:als-adult:v2");
    const mark = itemOf("markCriterion", { criterionId: "head-tilt", mark: "met" });
    expect(formatEntry(contextOf("en"), mark)).toBe("Head tilt: met");
    expect(formatEntry({ ...contextOf("en"), checklist }, mark)).toBe("head-tilt: met");
    expect(formatEntry({ ...contextOf("en"), checklist: undefined }, mark)).toBe("head-tilt: met");
    const unknown = itemOf("markCriterion", { criterionId: "nothing-like-it", mark: "notMet" });
    expect(formatEntry({ ...contextOf("en"), checklist }, unknown)).toBe(
      "nothing-like-it: not met",
    );
  });

  it("DB-04 names a selected scenario checklist by its title", () => {
    const checklist = scenarioChecklist("scenario:als-adult:v2");
    const item = itemOf("selectChecklist", { checklistId: "scenario:als-adult:v2" });
    expect(formatEntry({ ...contextOf("en"), checklist }, item)).toBe("Checklist: ALS adult");
    expect(formatEntry({ ...contextOf("cs"), checklist }, item)).toBe(
      "Kontrolní seznam: ALS dospělý",
    );
  });

  it("reads the titles and the reason of an entry in the language of the viewer", () => {
    const selected = itemOf("scenarioSelected", {
      scenarioId: "als-adult",
      checklistId: "scenario:als-adult:v2",
      title: { en: "ALS adult", cs: "ALS dospělý" },
      scenarioMs: 0,
    });
    const entered = itemOf("scenarioPhaseEntered", {
      fromPhaseId: null,
      toPhaseId: "vf-first-cycle",
      toTitle: { en: "VF – cycle 1", cs: "VF – 1. cyklus" },
      cause: "start",
      scenarioMs: 0,
    });
    const proposed = itemOf("scenarioTransitionProposed", {
      transitionIndex: 0,
      source: "monitor",
      reason: { en: "Shock 150 J", cs: "Výboj 150 J" },
      mode: "auto",
      scenarioMs: 5,
    });

    expect(formatEntry(contextOf("en"), selected)).toBe("Scenario selected: ALS adult");
    expect(formatEntry(contextOf("cs"), selected)).toBe("Scénář vybrán: ALS dospělý");
    expect(formatEntry(contextOf("en"), entered)).toBe("Scenario: phase VF – cycle 1 begins");
    expect(formatEntry(contextOf("cs"), entered)).toBe("Scénář: začíná fáze VF – 1. cyklus");
    expect(formatEntry(contextOf("en"), proposed)).toContain("Shock 150 J");
    expect(formatEntry(contextOf("cs"), proposed)).toContain("Výboj 150 J");
  });

  it("SI-13 shows an import as 'Scenario imported from file <file name>' in every language, the name as text", () => {
    const imported = itemOf("scenarioImported", {
      scenarioId: "import-1a2b3c4d",
      fileName: "<b>Ukázka</b>.yaml",
      sha256: "a".repeat(64),
      languages: ["cs", "uk"],
      warnings: [],
      definition: { id: "import-1a2b3c4d" },
    });

    expect(formatEntry(contextOf("en"), imported)).toBe(
      "Scenario imported from file <b>Ukázka</b>.yaml",
    );
    expect(formatEntry(contextOf("cs"), imported)).toBe(
      "Nahrán scénář ze souboru <b>Ukázka</b>.yaml",
    );
    expect(formatEntry(contextOf("uk"), imported)).toBe(
      "Сценарій завантажено з файлу <b>Ukázka</b>.yaml",
    );
  });
});
