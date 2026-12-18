import { describe, expect, expectTypeOf, it } from "vitest";

import { RunPhaseSchema, RunStateSchema } from "./run.js";
import {
  AllowedDevicesSchema,
  SCENARIO_DEVICE_ACTIONS,
  SessionDeviceSchema,
  SessionInfoSchema,
  SessionPublicInfoSchema,
  SessionScenarioSchema,
  SessionStateSchema,
  SessionStatusSchema,
} from "./session.js";

import type { SessionStatus } from "./session.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";

const device = {
  deviceInstanceId: INSTANCE_ID,
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
};

function lock(deviceId: string, missingActions: readonly string[]): Record<string, unknown> {
  return { deviceId, missingActions };
}

const run = {
  phase: "preparation",
  startedAtMs: null,
  endedAtMs: null,
  cycleStartedAtMs: null,
  paused: false,
  pausedTotalMs: 0,
  pauseStartedAtMs: null,
};
const info = {
  sessionId: SESSION_ID,
  sessionCode: "K7M2QX",
  status: "idle",
  allowedDevices: ["monitor-l15"],
};

describe("SessionStatusSchema", () => {
  it.each(["idle", "running", "paused", "ended"])("accepts %s", (status) => {
    expect(SessionStatusSchema.parse(status)).toBe(status);
  });

  it("lists exactly the four statuses", () => {
    expect(SessionStatusSchema.options).toEqual(["idle", "running", "paused", "ended"]);
  });

  it.each(["", "Running", "stopped", "started", 0, null])("rejects %s", (value) => {
    expect(SessionStatusSchema.safeParse(value).success).toBe(false);
  });

  it("SessionStatus is the inferred union", () => {
    expectTypeOf<SessionStatus>().toEqualTypeOf<"idle" | "running" | "paused" | "ended">();
  });
});

describe("AllowedDevicesSchema", () => {
  it("accepts a list with one known device", () => {
    expect(AllowedDevicesSchema.parse(["monitor-l15"])).toEqual(["monitor-l15"]);
  });

  it.each([
    ["an empty list", []],
    ["a duplicate device", ["monitor-l15", "monitor-l15"]],
    ["an unknown device", ["monitor-x9"]],
    ["a non-array", "monitor-l15"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(AllowedDevicesSchema.safeParse(value).success).toBe(false);
  });
});

describe("SessionDeviceSchema", () => {
  it("accepts a connected and a disconnected device", () => {
    expect(SessionDeviceSchema.parse(device)).toEqual(device);
    expect(SessionDeviceSchema.parse({ ...device, connected: false }).connected).toBe(false);
  });

  it.each([
    [
      "a missing connected flag",
      {
        deviceInstanceId: INSTANCE_ID,
        deviceId: "monitor-l15",
        label: null,
        setupProfileId: null,
      },
    ],
    ["a non-boolean connected flag", { ...device, connected: "yes" }],
    ["an unknown device id", { ...device, deviceId: "monitor-x9" }],
    ["an invalid instance id", { ...device, deviceInstanceId: "1" }],
    ["an unknown field", { ...device, extra: "x" }],
  ])("rejects %s", (_label, value) => {
    expect(SessionDeviceSchema.safeParse(value).success).toBe(false);
  });

  it("carries the label, null for a device without one", () => {
    expect(SessionDeviceSchema.parse({ ...device, label: "Bed 2" }).label).toBe("Bed 2");
    expect(SessionDeviceSchema.parse(device).label).toBeNull();
    expect(SessionDeviceSchema.safeParse({ ...device, label: undefined }).success).toBe(false);
  });

  it.each([
    [0, ""],
    [41, "a".repeat(41)],
  ])("rejects a label of %d characters", (_length, label) => {
    expect(SessionDeviceSchema.safeParse({ ...device, label }).success).toBe(false);
  });

  it.each([
    [1, "a"],
    [40, "a".repeat(40)],
  ])("accepts a label of %d character(s)", (_length, label) => {
    expect(SessionDeviceSchema.safeParse({ ...device, label }).success).toBe(true);
  });
});

describe("setup profiles in the session state", () => {
  it("carries the profile last sent to a device, null when none", () => {
    expect(SessionDeviceSchema.parse({ ...device, setupProfileId: "aed-training" })).toEqual({
      ...device,
      setupProfileId: "aed-training",
    });
    expect(SessionDeviceSchema.parse(device).setupProfileId).toBeNull();
  });

  it.each([
    ["a missing profile id", { setupProfileId: undefined }],
    ["a profile id that is not kebab-case", { setupProfileId: "aedTraining" }],
    ["a number as profile id", { setupProfileId: 3 }],
  ])("rejects %s", (_label, change) => {
    expect(SessionDeviceSchema.safeParse({ ...device, ...change }).success).toBe(false);
  });

  const state = {
    status: "idle",
    run,
    devices: [],
    nextAnalysisOverride: "auto",
    checklistId: null,
    defaultSetupProfiles: {},
    scenario: null,
  };

  it("carries the session default of the models that have one", () => {
    const defaults = { "monitor-l15": "als-training" };

    expect(SessionStateSchema.parse({ ...state, defaultSetupProfiles: defaults })).toEqual({
      ...state,
      defaultSetupProfiles: defaults,
    });
    expect(SessionStateSchema.parse(state).defaultSetupProfiles).toEqual({});
  });

  it.each([
    ["a missing field", undefined],
    ["an unknown device model", { "monitor-x9": "factory" }],
    ["a profile id that is not kebab-case", { "monitor-l15": "AlsTraining" }],
    ["null for a model", { "monitor-l15": null }],
    ["a list", ["factory"]],
  ])("rejects %s as the defaults", (_label, defaultSetupProfiles) => {
    expect(SessionStateSchema.safeParse({ ...state, defaultSetupProfiles }).success).toBe(false);
  });
});

describe("no monitor model in the session state", () => {
  const state = {
    status: "idle",
    run,
    devices: [],
    nextAnalysisOverride: "auto",
    checklistId: null,
    defaultSetupProfiles: {},
    scenario: null,
  };

  it("a state without a monitor model parses and carries none", () => {
    expect(SessionStateSchema.parse(state)).toEqual(state);
  });

  it("rejects a state that still has a monitor model", () => {
    expect(SessionStateSchema.safeParse({ ...state, monitorModel: "monitor-l15" }).success).toBe(
      false,
    );
  });
});

describe("SessionStateSchema", () => {
  const state = {
    status: "running",
    run,
    devices: [device],
    nextAnalysisOverride: "auto",
    checklistId: null,
    defaultSetupProfiles: {},
    scenario: null,
  };

  it("accepts a state with and without devices", () => {
    expect(SessionStateSchema.parse(state)).toEqual(state);
    expect(SessionStateSchema.parse({ ...state, status: "idle", devices: [] }).devices).toEqual([]);
  });

  it.each([
    ["an unknown status", { ...state, status: "done" }],
    ["missing devices", { ...state, devices: undefined }],
    ["an invalid device entry", { ...state, devices: [{ ...device, connected: 1 }] }],
    ["an unknown field", { ...state, extra: true }],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(SessionStateSchema.safeParse(value).success).toBe(false);
  });

  it.each(["shock", "noShock", "auto"])("carries the override %s", (override) => {
    expect(SessionStateSchema.parse({ ...state, nextAnalysisOverride: override })).toEqual({
      ...state,
      nextAnalysisOverride: override,
    });
  });

  it.each([
    ["a missing override", { nextAnalysisOverride: undefined }],
    ["an unknown override", { nextAnalysisOverride: "force" }],
    ["null as override", { nextAnalysisOverride: null }],
  ])("rejects %s", (_label, override) => {
    expect(SessionStateSchema.safeParse({ ...state, ...override }).success).toBe(false);
  });

  it("carries the selected checklist or null, and rejects a state without the field", () => {
    const compiled = "scenario:als-adult:v1";
    expect(SessionStateSchema.parse({ ...state, checklistId: compiled }).checklistId).toBe(
      compiled,
    );
    expect(SessionStateSchema.parse(state).checklistId).toBeNull();
    expect(SessionStateSchema.safeParse({ ...state, checklistId: undefined }).success).toBe(false);
    expect(SessionStateSchema.safeParse({ ...state, checklistId: "als-adult" }).success).toBe(
      false,
    );
    expect(SessionStateSchema.safeParse({ ...state, checklistId: 3 }).success).toBe(false);
  });

  it("carries the run, and rejects a state without one", () => {
    expect(SessionStateSchema.parse(state).run).toEqual(run);
    expect(SessionStateSchema.safeParse({ ...state, run: undefined }).success).toBe(false);
  });
});

describe("RunStateSchema", () => {
  const running = {
    phase: "running",
    startedAtMs: 1_000,
    endedAtMs: null,
    cycleStartedAtMs: 61_000,
    paused: false,
    pausedTotalMs: 0,
    pauseStartedAtMs: null,
  };

  it.each(["preparation", "running", "ended"])("accepts the phase %s", (phase) => {
    expect(RunPhaseSchema.parse(phase)).toBe(phase);
    expect(RunStateSchema.safeParse({ ...run, phase }).success).toBe(true);
  });

  it("lists exactly the three phases", () => {
    expect(RunPhaseSchema.options).toEqual(["preparation", "running", "ended"]);
  });

  it("accepts session times, zero included, and null for a time not reached", () => {
    expect(RunStateSchema.parse(running)).toEqual(running);
    expect(RunStateSchema.safeParse({ ...running, startedAtMs: 0 }).success).toBe(true);
    expect(
      RunStateSchema.safeParse({
        phase: "ended",
        startedAtMs: 0,
        endedAtMs: 5,
        cycleStartedAtMs: 0,
        paused: false,
        pausedTotalMs: 0,
        pauseStartedAtMs: null,
      }).success,
    ).toBe(true);
  });

  it.each([
    ["an unknown phase", { phase: "paused" }],
    ["a negative time", { startedAtMs: -1 }],
    ["a fractional time", { cycleStartedAtMs: 1.5 }],
    ["a missing time", { endedAtMs: undefined }],
    ["a string time", { startedAtMs: "1" }],
    ["an extra key", { extra: 1 }],
    ["a paused flag that is not a boolean", { paused: "no" }],
    ["a negative pausedTotalMs", { pausedTotalMs: -1 }],
    ["a fractional pausedTotalMs", { pausedTotalMs: 1.5 }],
    ["a negative pauseStartedAtMs", { paused: true, pauseStartedAtMs: -1 }],
  ])("rejects %s", (_label, override) => {
    expect(RunStateSchema.safeParse({ ...running, ...override }).success).toBe(false);
  });

  it("RP-01 reads a run without the pause fields as a run that was never paused", () => {
    const { paused, pausedTotalMs, pauseStartedAtMs, ...old } = running;

    expect(paused).toBe(false);
    expect(pausedTotalMs).toBe(0);
    expect(pauseStartedAtMs).toBeNull();
    expect(RunStateSchema.parse(old)).toEqual(running);
  });

  it("RP-01 accepts a paused run with the time the pause began and the paused time so far", () => {
    const paused = { ...running, paused: true, pausedTotalMs: 4_000, pauseStartedAtMs: 30_000 };

    expect(RunStateSchema.parse(paused)).toEqual(paused);
    expect(RunStateSchema.safeParse({ ...paused, pauseStartedAtMs: 0 }).success).toBe(true);
  });

  it.each([
    ["paused without the time the pause began", { paused: true, pauseStartedAtMs: null }],
    ["a pause start while not paused", { paused: false, pauseStartedAtMs: 30_000 }],
  ])("RP-01 rejects %s", (_label, override) => {
    expect(RunStateSchema.safeParse({ ...running, ...override }).success).toBe(false);
  });
});

describe("SessionInfoSchema", () => {
  it("accepts full session info", () => {
    expect(SessionInfoSchema.parse(info)).toEqual(info);
  });

  it("accepts a lower-case session code and returns it upper-cased", () => {
    expect(SessionInfoSchema.parse({ ...info, sessionCode: "k7m2qx" })).toEqual({
      ...info,
      sessionCode: "K7M2QX",
    });
  });

  it.each([
    ["a missing session code", { ...info, sessionCode: undefined }],
    ["a session code with a character outside the alphabet", { ...info, sessionCode: "k7m2q0" }],
    ["an invalid session id", { ...info, sessionId: "abc" }],
    ["an unknown status", { ...info, status: "open" }],
    ["no allowed devices", { ...info, allowedDevices: [] }],
    ["an instructor token field", { ...info, instructorToken: "A".repeat(43) }],
  ])("rejects %s", (_label, value) => {
    expect(SessionInfoSchema.safeParse(value).success).toBe(false);
  });
});

describe("SessionPublicInfoSchema", () => {
  const publicInfo = {
    allowedDevices: ["monitor-l15"],
    status: "running",
    lockedDevices: [],
  };

  it("accepts public session info", () => {
    expect(SessionPublicInfoSchema.parse(publicInfo)).toEqual(publicInfo);
  });

  it("MP-07 lists the locked models with what each lacks", () => {
    const info = {
      ...publicInfo,
      allowedDevices: ["monitor-b8", "monitor-l15"],
      lockedDevices: [
        {
          deviceId: "monitor-b8",
          missingActions: ["defibrillate", "pacingChanged", "analysisStarted"],
        },
      ],
    };

    expect(SessionPublicInfoSchema.parse(info)).toEqual(info);
  });

  it.each([
    ["an exists field", { ...publicInfo, exists: true }],
    ["a missing status", { allowedDevices: ["monitor-l15"], lockedDevices: [] }],
    ["no allowed devices", { ...publicInfo, allowedDevices: [] }],
    ["a session id", { ...publicInfo, sessionId: SESSION_ID }],
    ["a monitor model", { ...publicInfo, monitorModel: "monitor-l15" }],
    ["MP-07 a missing lockedDevices", { allowedDevices: ["monitor-l15"], status: "running" }],
    [
      "MP-07 an unknown locked model",
      { ...publicInfo, lockedDevices: [lock("Monitor L15", ["defibrillate"])] },
    ],
    [
      "MP-07 a locked model without missing actions",
      { ...publicInfo, lockedDevices: [lock("monitor-b8", [])] },
    ],
    [
      "MP-07 an action a scenario never waits for",
      { ...publicInfo, lockedDevices: [lock("monitor-b8", ["eventMarked"])] },
    ],
    [
      "MP-07 an extra field of a locked model",
      { ...publicInfo, lockedDevices: [{ ...lock("monitor-b8", ["defibrillate"]), label: "x" }] },
    ],
  ])("rejects %s", (_label, value) => {
    expect(SessionPublicInfoSchema.safeParse(value).success).toBe(false);
  });

  it("MP-07 the scenario actions are listed in the order shock, sync, pacing, analysis, 12-lead", () => {
    expect(SCENARIO_DEVICE_ACTIONS).toEqual([
      "defibrillate",
      "syncChanged",
      "pacingChanged",
      "analysisStarted",
      "twelveLeadAcquired",
    ]);
  });
});

describe("the scenario in the session state", () => {
  const state = {
    status: "running",
    run,
    devices: [],
    nextAnalysisOverride: "auto",
    checklistId: null,
    defaultSetupProfiles: {},
    scenario: null,
  };
  const scenario = {
    scenarioId: "als-adult",
    phaseId: "vf-second-cycle",
    phaseIndex: 1,
    phaseCount: 6,
    mode: "auto",
    ended: false,
    overridden: false,
  };

  it("carries the small scenario summary, or null in the manual mode", () => {
    expect(SessionStateSchema.parse({ ...state, scenario })).toEqual({ ...state, scenario });
    expect(SessionStateSchema.parse(state).scenario).toBeNull();
    expect(SessionScenarioSchema.parse(scenario)).toEqual(scenario);
  });

  it("the scenario field is required", () => {
    const withoutScenario = Object.fromEntries(
      Object.entries(state).filter(([key]) => key !== "scenario"),
    );

    expect(SessionStateSchema.safeParse(withoutScenario).success).toBe(false);
  });

  it.each([
    ["a missing scenario id", { scenarioId: undefined }],
    ["a scenario id that is not kebab-case", { scenarioId: "Als Adult" }],
    ["a phase id that is not kebab-case", { phaseId: "VF" }],
    ["a negative phase index", { phaseIndex: -1 }],
    ["a fractional phase index", { phaseIndex: 0.5 }],
    ["a phase count of 0", { phaseCount: 0 }],
    ["an unknown mode", { mode: "manual" }],
    ["a text as ended", { ended: "yes" }],
    ["a missing overridden flag", { overridden: undefined }],
    ["an extra field", { extra: 1 }],
  ])("rejects %s", (_label, change) => {
    expect(SessionScenarioSchema.safeParse({ ...scenario, ...change }).success).toBe(false);
  });
});
