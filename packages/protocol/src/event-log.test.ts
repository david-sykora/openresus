import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import { DEVICE_ACTION_TYPES } from "./device-action.js";
import { EventLogEntrySchema, EventSourceSchema, eventEntry } from "./event-log.js";
import { deviceActionInputs, instructorCommandInputs } from "./fixtures.test-support.js";

import type { EventLogEntry, EventLogEntryType } from "./event-log.js";

const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";

/** Commands the server logs under another entry type (setup entries), so they are not entry types themselves. */
const COMMANDS_WITH_OWN_ENTRY: ReadonlySet<string> = new Set([
  "pauseRun",
  "resumeRun",
  "recordAnalysis",
  "setHemodynamics",
  "selectScenario",
  "confirmTransition",
  "rejectTransition",
  "fireTransition",
  "goToPhase",
  "setTransitionMode",
  "endScenario",
  "setPatientFromPhase",
]);

const COMMAND_TYPES = [
  "setRhythm",
  "setVitals",
  "applyPreset",
  "setAttachment",
  "setFlags",
  "setPacingResponse",
  "setEcgPathology",
  "scenarioImported",
  "scenarioSelected",
  "scenarioPhaseEntered",
  "scenarioTransitionProposed",
  "scenarioTransitionDismissed",
  "scenarioModeChanged",
  "scenarioPatientOverridden",
  "scenarioPatientReapplied",
  "scenarioEnded",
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
  "setDeviceLabel",
  "removeDevice",
  "recordEvent",
  "amendEvent",
  "retractEvent",
  "annotateEvent",
  "selectChecklist",
  "markCriterion",
  "setCategoryNote",
  "endSession",
] as const;

interface EntryInput {
  readonly seq: number;
  readonly sessionTimeMs: number;
  readonly source: string;
  readonly type: string;
  readonly deviceInstanceId?: string;
  readonly payload: Record<string, unknown>;
}

function withoutType(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "type"));
}

function withoutKey(value: Record<string, unknown>, name: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== name));
}

function entryInputs(): readonly EntryInput[] {
  const lifecycle: readonly EntryInput[] = [
    { seq: 0, sessionTimeMs: 0, source: "server", type: "sessionStarted", payload: {} },
    { seq: 99, sessionTimeMs: 600_000, source: "server", type: "sessionEnded", payload: {} },
    {
      seq: 12,
      sessionTimeMs: 61_000,
      source: "server",
      type: "shockOutcomeApplied",
      payload: { shockSeq: 11, outcome: { kind: "preset", presetId: "rosc" }, via: "preset" },
    },
    {
      seq: 13,
      sessionTimeMs: 62_000,
      source: "server",
      type: "pacingCaptureChanged",
      payload: { deviceInstanceId: INSTANCE_ID, captured: true, mechanical: false },
    },
    { seq: 15, sessionTimeMs: 64_000, source: "instructor", type: "runPaused", payload: {} },
    { seq: 16, sessionTimeMs: 65_000, source: "instructor", type: "runResumed", payload: {} },
    {
      seq: 17,
      sessionTimeMs: 66_000,
      source: "device",
      type: "rhythmAnalysed",
      deviceInstanceId: INSTANCE_ID,
      payload: { source: "device", deviceInstanceId: INSTANCE_ID },
    },
    {
      seq: 18,
      sessionTimeMs: 67_000,
      source: "instructor",
      type: "rhythmAnalysed",
      payload: { source: "instructor" },
    },
    {
      seq: 19,
      sessionTimeMs: 68_000,
      source: "instructor",
      type: "hemodynamicsChanged",
      payload: { value: "unstable" },
    },
  ];
  const scenario: readonly EntryInput[] = [
    {
      seq: 26,
      sessionTimeMs: 1_000,
      source: "server",
      type: "scenarioSelected",
      payload: { scenarioId: "als-adult", checklistId: "scenario:als-adult:v1", scenarioMs: 0 },
    },
    {
      seq: 25,
      sessionTimeMs: 900,
      source: "instructor",
      type: "scenarioImported",
      payload: {
        scenarioId: "import-1a2b3c4d",
        fileName: "my-scenario.yaml",
        sha256: "0".repeat(64),
        languages: ["cs"],
        warnings: [],
        definition: { id: "import-1a2b3c4d", version: 1 },
      },
    },
    {
      seq: 27,
      sessionTimeMs: 2_000,
      source: "server",
      type: "scenarioPhaseEntered",
      payload: { fromPhaseId: null, toPhaseId: "vf-first-cycle", cause: "start", scenarioMs: 0 },
    },
    {
      seq: 28,
      sessionTimeMs: 3_000,
      source: "server",
      type: "scenarioTransitionProposed",
      payload: {
        transitionIndex: 0,
        source: "monitor",
        reason: { en: "Shock 200 J, condition ≥ 150 J" },
        mode: "auto",
        scenarioMs: 1_000,
      },
    },
    {
      seq: 29,
      sessionTimeMs: 4_000,
      source: "server",
      type: "scenarioTransitionDismissed",
      payload: { transitionIndex: 0, cause: "cancelled", scenarioMs: 2_000 },
    },
    {
      seq: 100,
      sessionTimeMs: 5_000,
      source: "server",
      type: "scenarioModeChanged",
      payload: { mode: "ask", scenarioMs: 3_000 },
    },
    {
      seq: 101,
      sessionTimeMs: 6_000,
      source: "server",
      type: "scenarioPatientOverridden",
      payload: { command: "setRhythm", scenarioMs: 4_000 },
    },
    {
      seq: 102,
      sessionTimeMs: 7_000,
      source: "server",
      type: "scenarioPatientReapplied",
      payload: { scenarioMs: 5_000 },
    },
    {
      seq: 103,
      sessionTimeMs: 8_000,
      source: "server",
      type: "scenarioEnded",
      payload: { cause: "stopped", scenarioMs: 6_000 },
    },
    {
      seq: 104,
      sessionTimeMs: 1_000,
      source: "instructor",
      type: "selectChecklist",
      payload: { checklistId: "scenario:als-adult:v1" },
    },
  ];
  const actions = deviceActionInputs().map((action, index) => ({
    seq: index + 1,
    sessionTimeMs: action.at,
    source: "device",
    type: action.type,
    deviceInstanceId: INSTANCE_ID,
    payload: withoutType({ ...action }),
  }));
  const commands = instructorCommandInputs()
    .filter((command) => !COMMANDS_WITH_OWN_ENTRY.has(command.type))
    .map((command, index) => ({
      seq: index + 30,
      sessionTimeMs: 30_000 + index,
      source: "instructor",
      type: command.type,
      payload: withoutType({ ...command }),
    }));
  return [...lifecycle, ...scenario, ...actions, ...commands];
}

function first(type: string): EntryInput {
  const found = entryInputs().find((entry) => entry.type === type);
  if (found === undefined) {
    throw new Error(`missing entry for ${type}`);
  }
  return found;
}

function ok(value: unknown): boolean {
  return EventLogEntrySchema.safeParse(value).success;
}

describe("EventSourceSchema", () => {
  it("is exactly device, instructor and server", () => {
    expect(EventSourceSchema.options).toEqual(["device", "instructor", "server"]);
  });

  it.each(["", "Device", "client", "system", 1])("rejects %j", (source) => {
    expect(EventSourceSchema.safeParse(source).success).toBe(false);
  });
});

describe("EventLogEntrySchema", () => {
  it("covers the device actions, the instructor commands and the session events", () => {
    const types = EventLogEntrySchema.options.map((option) => option.shape.type.value);

    expect(types).toEqual([
      "sessionStarted",
      "sessionEnded",
      "shockOutcomeApplied",
      "pacingCaptureChanged",
      "runPaused",
      "runResumed",
      "rhythmAnalysed",
      "hemodynamicsChanged",
      ...DEVICE_ACTION_TYPES,
      ...COMMAND_TYPES,
    ]);
    expect(new Set(types).size).toBe(types.length);
  });

  it.each(entryInputs().map((entry) => [entry.type, entry] as const))(
    "round-trips an entry of type %s",
    (_type, entry) => {
      const parsed = EventLogEntrySchema.parse(entry);

      expect(parsed).toEqual(entry);
      expect(EventLogEntrySchema.parse(JSON.parse(JSON.stringify(parsed)) as unknown)).toEqual(
        parsed,
      );
    },
  );

  it.each(entryInputs().map((entry) => [entry.type, entry] as const))(
    "rejects an entry of type %s with an extra key or an extra payload key",
    (_type, entry) => {
      expect(ok({ ...entry, extra: 1 })).toBe(false);
      expect(ok({ ...entry, payload: { ...entry.payload, extra: 1 } })).toBe(false);
    },
  );

  it.each(entryInputs().map((entry) => [entry.type, entry] as const))(
    "rejects an entry of type %s whose payload carries its own type",
    (type, entry) => {
      expect(ok({ ...entry, payload: { ...entry.payload, type } })).toBe(false);
    },
  );

  it("accepts an entry without a deviceInstanceId and rejects an invalid one", () => {
    expect(ok(first("setRhythm"))).toBe(true);
    expect(ok({ ...first("powerChanged"), deviceInstanceId: "dev-1" })).toBe(false);
  });

  it("rejects a payload of another type", () => {
    expect(ok({ ...first("defibrillate"), payload: first("powerChanged").payload })).toBe(false);
    expect(ok({ ...first("setRhythm"), type: "setVitals" })).toBe(false);
    expect(ok({ ...first("sessionStarted"), payload: { on: true } })).toBe(false);
  });

  it("validates the payload with the rules of the action", () => {
    const shock = first("defibrillate");

    expect(ok({ ...shock, payload: { ...shock.payload, energyJ: 361 } })).toBe(false);
    expect(ok({ ...shock, payload: { ...shock.payload, energyJ: 360 } })).toBe(true);
  });

  it("PM-06 logs setPacingResponse with the payload of the command and refuses an empty one", () => {
    const entry = first("setPacingResponse");

    expect(entry.payload).toEqual({
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    });
    expect(ok(entry)).toBe(true);
    expect(ok({ ...entry, payload: { mechanicalCapture: false } })).toBe(true);
    expect(ok({ ...entry, payload: {} })).toBe(false);
    expect(ok({ ...entry, payload: { captureThresholdMa: 201 } })).toBe(false);
  });

  it("PX-07 logs setEcgPathology with the three fields as sent and refuses a broken value", () => {
    const entry = first("setEcgPathology");

    expect(entry.source).toBe("instructor");
    expect(entry.payload).toEqual({ preset: "stemiProximalLad", stMm: 4.5, stage: "acute" });
    expect(ok(entry)).toBe(true);
    expect(ok({ ...entry, payload: { preset: "none", stMm: null, stage: null } })).toBe(true);
    expect(ok({ ...entry, payload: { preset: "stemiProximalLad", stMm: 4.5, stage: null } })).toBe(
      false,
    );
    expect(ok({ ...entry, payload: { preset: "stemiProximalLad", stMm: 4.5 } })).toBe(false);
    expect(ok({ ...entry, payload: { preset: "wellensA", stMm: 1, stage: null } })).toBe(false);
  });

  it("refuses the entry types nothing writes any more", () => {
    const entry = { seq: 1, sessionTimeMs: 0, source: "instructor" };

    expect(ok({ ...entry, type: "monitorModelChanged", payload: { deviceId: "monitor-c3" } })).toBe(
      false,
    );
    expect(ok({ ...entry, type: "setMonitorModel", payload: { deviceId: "monitor-c3" } })).toBe(
      false,
    );
  });

  it("RP-03 runPaused and runResumed are entries without a payload", () => {
    for (const type of ["runPaused", "runResumed"]) {
      const entry = first(type);

      expect(entry.source).toBe("instructor");
      expect(ok(entry)).toBe(true);
      expect(ok({ ...entry, payload: { reason: "x" } })).toBe(false);
    }
  });

  it("RP-04 rhythmAnalysed carries the source and, for a device, its instance", () => {
    const device = first("rhythmAnalysed");

    expect(ok(device)).toBe(true);
    expect(ok({ ...device, payload: { source: "instructor" } })).toBe(true);
    expect(ok({ ...device, payload: { source: "server" } })).toBe(false);
    expect(ok({ ...device, payload: {} })).toBe(false);
    expect(ok({ ...device, payload: { source: "device", deviceInstanceId: "dev-1" } })).toBe(false);
  });

  it("RP-05 hemodynamicsChanged carries the value and nothing else", () => {
    const entry = first("hemodynamicsChanged");

    expect(ok(entry)).toBe(true);
    expect(ok({ ...entry, payload: { value: "stable" } })).toBe(true);
    expect(ok({ ...entry, payload: { value: "shocked" } })).toBe(false);
    expect(ok({ ...entry, payload: {} })).toBe(false);
    expect(ok({ ...entry, payload: { value: "stable", transitionMs: 0 } })).toBe(false);
  });

  it("RP-03 RP-05 the commands pauseRun, resumeRun, recordAnalysis and setHemodynamics are not entry types", () => {
    const types = EventLogEntrySchema.options.map((option) => option.shape.type.value);

    for (const command of ["pauseRun", "resumeRun", "recordAnalysis", "setHemodynamics"]) {
      expect(types).not.toContain(command);
    }
  });

  it("pacingCaptureChanged is a server entry with the device, captured and mechanical", () => {
    const entry = first("pacingCaptureChanged");

    expect(entry.source).toBe("server");
    expect(ok(entry)).toBe(true);
    for (const [captured, mechanical] of [
      [true, true],
      [true, false],
      [false, false],
    ]) {
      expect(
        ok({ ...entry, payload: { deviceInstanceId: INSTANCE_ID, captured, mechanical } }),
      ).toBe(true);
    }
  });

  it.each([
    ["a missing device", { captured: true, mechanical: false }],
    ["an invalid device id", { deviceInstanceId: "dev-1", captured: true, mechanical: false }],
    ["a missing captured", { deviceInstanceId: INSTANCE_ID, mechanical: false }],
    ["a missing mechanical", { deviceInstanceId: INSTANCE_ID, captured: true }],
    [
      "captured that is not a boolean",
      { deviceInstanceId: INSTANCE_ID, captured: 1, mechanical: false },
    ],
    [
      "mechanical that is null",
      { deviceInstanceId: INSTANCE_ID, captured: true, mechanical: null },
    ],
  ])("rejects pacingCaptureChanged with %s", (_label, payload) => {
    expect(ok({ ...first("pacingCaptureChanged"), payload })).toBe(false);
  });

  it("logs syncChanged, analysisStarted and nibpFailed with the payload of the action", () => {
    expect(first("syncChanged").payload).toEqual({ on: true, at: 62_500 });
    expect(first("analysisStarted").payload).toEqual({ at: 62_800 });
    expect(first("nibpFailed").payload).toEqual({ kind: "weakPulse", at: 64_500 });
    expect(ok({ ...first("nibpFailed"), payload: { kind: "automatic", at: 1 } })).toBe(false);
    expect(ok({ ...first("nibpFailed"), payload: { kind: null, at: 1 } })).toBe(false);
    expect(ok({ ...first("syncChanged"), payload: { at: 1 } })).toBe(false);
  });

  it("logs both NIBP failure commands with their payload", () => {
    expect(first("setNextNibpFailure").payload).toEqual({
      deviceInstanceId: INSTANCE_ID,
      kind: "timeOut",
    });
    expect(first("failNibpNow").payload).toEqual({
      deviceInstanceId: INSTANCE_ID,
      kind: "overpressure",
    });
    expect(ok(first("setNextNibpFailure"))).toBe(true);
    expect(
      ok({
        ...first("setNextNibpFailure"),
        payload: { deviceInstanceId: INSTANCE_ID, kind: null },
      }),
    ).toBe(true);
    expect(ok({ ...first("setNextNibpFailure"), payload: { deviceInstanceId: INSTANCE_ID } })).toBe(
      false,
    );
    expect(
      ok({ ...first("failNibpNow"), payload: { deviceInstanceId: INSTANCE_ID, kind: null } }),
    ).toBe(false);
  });

  it("validates both payload variants of setAttachment", () => {
    const entries = entryInputs().filter((entry) => entry.type === "setAttachment");

    expect(entries).toHaveLength(2);
    expect(entries.every((entry) => ok(entry))).toBe(true);
    expect(ok({ ...entries[0], payload: { attachment: "pads", value: "yes" } })).toBe(false);
    expect(ok({ ...entries[1], payload: { attachment: "ecgLeads", value: true } })).toBe(false);
  });

  it.each([
    ["an unknown type", { type: "defibrillated" }],
    ["a missing type", { type: undefined }],
    ["an unknown source", { source: "client" }],
    ["a negative seq", { seq: -1 }],
    ["a fractional seq", { seq: 1.5 }],
    ["a negative session time", { sessionTimeMs: -1 }],
    ["a fractional session time", { sessionTimeMs: 0.5 }],
    ["a missing payload", { payload: undefined }],
    ["a null payload", { payload: null }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ ...first("powerChanged"), ...override })).toBe(false);
  });

  it("rejects entries without seq, session time or source", () => {
    for (const key of ["seq", "sessionTimeMs", "source"]) {
      const without = Object.fromEntries(
        Object.entries(first("powerChanged")).filter(([name]) => name !== key),
      );

      expect(ok(without)).toBe(false);
    }
  });

  it("narrows the payload on the type", () => {
    const entry: EventLogEntry = EventLogEntrySchema.parse(first("defibrillate"));

    expect(entry.type === "defibrillate" ? entry.payload.energyJ : undefined).toBe(200);
    expectTypeOf<EventLogEntryType>().toExtend<string>();
  });
});

describe("eventEntry", () => {
  it("builds the entry schema of any payload", () => {
    const schema = eventEntry("custom", z.strictObject({ count: z.int() }));
    const entry = {
      seq: 1,
      sessionTimeMs: 2,
      source: "server",
      type: "custom",
      payload: { count: 3 },
    };

    expect(schema.parse(entry)).toEqual(entry);
    expect(schema.safeParse({ ...entry, payload: { count: "3" } }).success).toBe(false);
    expect(schema.safeParse({ ...entry, type: "other" }).success).toBe(false);
  });
});

describe("entry types without a command", () => {
  it("commands that do not exist are neither entry types nor instructor commands", () => {
    const commandTypes = instructorCommandInputs().map((command) => command.type as string);
    const removed = [
      "giveMedication",
      "startScenario",
      "pauseScenario",
      "resumeScenario",
      "stopScenario",
      "triggerManual",
    ];

    for (const type of removed) {
      expect(ok({ seq: 1, sessionTimeMs: 0, source: "instructor", type, payload: {} })).toBe(false);
      expect(commandTypes).not.toContain(type);
    }
  });

  it("selectChecklist is an entry the server writes, not a command a client sends", () => {
    const commandTypes = instructorCommandInputs().map((command) => command.type as string);

    expect(commandTypes).not.toContain("selectChecklist");
    expect(ok(first("selectChecklist"))).toBe(true);
    expect(ok({ ...first("selectChecklist"), payload: { checklistId: null } })).toBe(true);
    expect(ok({ ...first("selectChecklist"), payload: {} })).toBe(false);
  });
});

describe("scenario entries", () => {
  const SCENARIO_TYPES = [
    "scenarioSelected",
    "scenarioPhaseEntered",
    "scenarioTransitionProposed",
    "scenarioTransitionDismissed",
    "scenarioModeChanged",
    "scenarioPatientOverridden",
    "scenarioPatientReapplied",
    "scenarioEnded",
  ];

  it.each(SCENARIO_TYPES)("%s is a server entry and carries scenarioMs", (type) => {
    const entry = first(type);

    expect(entry.source).toBe("server");
    expect(ok(entry)).toBe(true);
    expect(ok({ ...entry, payload: { ...entry.payload, scenarioMs: -1 } })).toBe(false);
    const withoutMs = withoutKey(entry.payload, "scenarioMs");
    expect(ok({ ...entry, payload: withoutMs })).toBe(false);
  });

  it("scenarioSelected names the scenario and the checklist it compiles to", () => {
    const entry = first("scenarioSelected");

    const withChecklist = (checklistId: string): boolean =>
      ok({ ...entry, payload: { ...entry.payload, checklistId } });
    expect(withChecklist("scenario:als-adult:v1")).toBe(true);
    expect(withChecklist("als-adult")).toBe(false);
    expect(withChecklist("Scenario:x")).toBe(false);
    expect(ok({ ...entry, payload: { ...entry.payload, scenarioId: "Als Adult" } })).toBe(false);
  });

  it.each([
    ["scenarioSelected", "title"],
    ["scenarioPhaseEntered", "toTitle"],
    ["scenarioTransitionProposed", "toTitle"],
    ["scenarioTransitionDismissed", "toTitle"],
  ])("%s may carry the %s as a localized text with English", (type, field) => {
    const entry = first(type);
    const withText = (text: unknown): boolean =>
      ok({ ...entry, payload: { ...entry.payload, [field]: text } });

    expect(withText({ en: "Second cycle", cs: "2. cyklus" })).toBe(true);
    expect(withText({ en: "Second cycle" })).toBe(true);
    expect(withText({ en: "x".repeat(200) })).toBe(true);
    expect(withText({ en: "x".repeat(201) })).toBe(false);
    expect(withText({ cs: "2. cyklus" })).toBe(false);
    expect(withText({ en: "Second cycle", de: "x" })).toBe(false);
    expect(withText("Second cycle")).toBe(false);
  });

  it.each(["start", "auto", "confirmed", "forced", "jump"])(
    "scenarioPhaseEntered accepts the cause %s",
    (cause) => {
      const entry = first("scenarioPhaseEntered");

      expect(ok({ ...entry, payload: { ...entry.payload, cause } })).toBe(true);
    },
  );

  it("scenarioPhaseEntered refuses an unknown cause and a missing target", () => {
    const entry = first("scenarioPhaseEntered");

    expect(ok({ ...entry, payload: { ...entry.payload, cause: "manual" } })).toBe(false);
    expect(ok({ ...entry, payload: { ...entry.payload, toPhaseId: null } })).toBe(false);
    expect(ok({ ...entry, payload: { ...entry.payload, fromPhaseId: "vf-second-cycle" } })).toBe(
      true,
    );
  });

  it("scenarioTransitionProposed takes the reason as a localized text", () => {
    const entry = first("scenarioTransitionProposed");

    for (const reason of [{ en: "Shock 200 J", cs: "Výboj 200 J" }, { en: "Shock 200 J" }]) {
      expect(ok({ ...entry, payload: { ...entry.payload, reason } })).toBe(true);
    }
    for (const reason of [
      "",
      "Shock 200 J",
      { cs: "Výboj" },
      { en: "" },
      { en: "x".repeat(201) },
    ]) {
      expect(ok({ ...entry, payload: { ...entry.payload, reason } })).toBe(false);
    }
  });

  it("scenarioTransitionProposed takes a source, a mode and an index from 0 to 5", () => {
    const entry = first("scenarioTransitionProposed");

    for (const source of ["monitor", "task", "patient", "time", "instructor"]) {
      expect(ok({ ...entry, payload: { ...entry.payload, source } })).toBe(true);
    }
    expect(ok({ ...entry, payload: { ...entry.payload, source: "event" } })).toBe(false);
    expect(ok({ ...entry, payload: { ...entry.payload, mode: "manual" } })).toBe(false);
    expect(ok({ ...entry, payload: { ...entry.payload, transitionIndex: 5 } })).toBe(true);
    expect(ok({ ...entry, payload: { ...entry.payload, transitionIndex: 6 } })).toBe(false);
    expect(ok({ ...entry, payload: { ...entry.payload, transitionIndex: -1 } })).toBe(false);
  });

  it.each(["cancelled", "rejected", "replaced"])(
    "scenarioTransitionDismissed accepts the cause %s",
    (cause) => {
      const entry = first("scenarioTransitionDismissed");

      expect(ok({ ...entry, payload: { ...entry.payload, cause } })).toBe(true);
    },
  );

  it("scenarioTransitionDismissed refuses an unknown cause", () => {
    const entry = first("scenarioTransitionDismissed");

    expect(ok({ ...entry, payload: { ...entry.payload, cause: "timeout" } })).toBe(false);
  });

  it.each(["setRhythm", "setVitals", "setHemodynamics", "applyPreset"])(
    "scenarioPatientOverridden accepts the command %s",
    (command) => {
      const entry = first("scenarioPatientOverridden");

      expect(ok({ ...entry, payload: { ...entry.payload, command } })).toBe(true);
    },
  );

  it("scenarioPatientOverridden refuses other commands", () => {
    const entry = first("scenarioPatientOverridden");

    expect(ok({ ...entry, payload: { ...entry.payload, command: "setFlags" } })).toBe(false);
  });

  it.each(["finished", "stopped"])("scenarioEnded accepts the cause %s", (cause) => {
    const entry = first("scenarioEnded");

    expect(ok({ ...entry, payload: { ...entry.payload, cause } })).toBe(true);
    expect(ok({ ...entry, payload: { ...entry.payload, cause: "aborted" } })).toBe(false);
  });

  it("scenarioModeChanged accepts auto and ask only", () => {
    const entry = first("scenarioModeChanged");

    expect(ok({ ...entry, payload: { ...entry.payload, mode: "auto" } })).toBe(true);
    expect(ok({ ...entry, payload: { ...entry.payload, mode: "off" } })).toBe(false);
  });

  it("the scenario commands are not entry types", () => {
    const types = EventLogEntrySchema.options.map((option) => option.shape.type.value);

    for (const command of [
      "selectScenario",
      "confirmTransition",
      "rejectTransition",
      "fireTransition",
      "goToPhase",
      "setTransitionMode",
      "endScenario",
      "setPatientFromPhase",
    ]) {
      expect(types).not.toContain(command);
    }
  });
});
