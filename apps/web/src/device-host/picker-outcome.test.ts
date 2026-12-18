import { describe, expect, it } from "vitest";

import { deviceRegistry } from "../devices/registry.js";
import { loadPickerOutcome } from "./picker-outcome.js";
import { createTestServices } from "./services.test-support.js";

import type { PickerOutcome } from "./picker-outcome.js";

const ALL_MODELS = ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"];

/** The public information of a session that allows all five models of the protocol. */
function fiveModels(
  lockedDevices: readonly Record<string, unknown>[] = [],
  allowedDevices: readonly string[] = ALL_MODELS,
): Record<string, unknown> {
  return { allowedDevices, status: "running", lockedDevices };
}

async function outcomeOf(body: Record<string, unknown>): Promise<PickerOutcome> {
  const { services } = createTestServices({
    devices: deviceRegistry,
    http: { status: 200, body },
  });
  return loadPickerOutcome("AB3K9Q", services);
}

/** The model ids of a ready outcome, in the order the picker lists them. */
function listedModels(outcome: PickerOutcome): readonly string[] {
  return outcome.kind === "ready"
    ? outcome.devices.map((device) => device.definition.manifest.id)
    : [];
}

describe("loadPickerOutcome with a session that allows every model (MP-08)", () => {
  it("D3-SET-004 MP-08 lists the allowed models in the order of the registry, MonitorD3 fourth and MonitorG1 last", async () => {
    const outcome = await outcomeOf(fiveModels());

    expect(outcome.kind).toBe("ready");
    expect(listedModels(outcome)).toEqual(ALL_MODELS);
  });

  it("MP-08 keeps the order of the registry whatever the order of the session's allowedDevices", async () => {
    const outcome = await outcomeOf(fiveModels([], ["monitor-d3", "monitor-b8", "monitor-l15"]));

    expect(listedModels(outcome)).toEqual(["monitor-l15", "monitor-b8", "monitor-d3"]);
  });

  it("MP-08 names no chosen model: nothing is first or marked", async () => {
    const outcome = await outcomeOf(fiveModels());

    expect(outcome).not.toHaveProperty("chosenModel");
  });

  it("the web registry has the MonitorD3 entry as the fourth model and MonitorG1 as the fifth", () => {
    expect(deviceRegistry.map((device) => device.manifest.id)).toEqual(ALL_MODELS);
  });
});

describe("the picture of each model (MP-31, MP-34)", () => {
  it("MP-31 gives each of the five models the device front of its own files in the landing set", async () => {
    const outcome = await outcomeOf(fiveModels());
    const sources = outcome.kind === "ready" ? outcome.devices.map((device) => device.picture) : [];
    expect(sources.map((source) => source?.src.match(/monitor-(\w+)-device-640/u)?.[1])).toEqual([
      "l15",
      "c3",
      "b8",
      "d3",
      "g1",
    ]);
    for (const source of sources) {
      expect(source?.srcset).toMatch(/-device-640\S*\.webp 640w, \S*-device-1280\S*\.webp 1280w$/u);
    }
  });

  it("MP-31 carries the picture of a locked model too", async () => {
    const outcome = await outcomeOf(
      fiveModels([{ deviceId: "monitor-b8", missingActions: ["defibrillate"] }]),
    );
    const locked = outcome.kind === "ready" ? outcome.devices[2] : undefined;
    expect(locked?.missingActions).toEqual(["defibrillate"]);
    expect(locked?.picture?.src).toContain("monitor-b8-device-640");
  });
});

describe("the kind of each model (MP-22)", () => {
  it("MP-22 G1-PLT-061 calls the four models with therapy a monitor and defibrillator, MonitorG1 among them, and MonitorB8 a patient monitor", async () => {
    const outcome = await outcomeOf(fiveModels());

    expect(outcome.kind === "ready" ? outcome.devices.map((device) => device.kind) : []).toEqual([
      "therapy",
      "therapy",
      "monitor",
      "therapy",
      "therapy",
    ]);
  });
});

describe("loadPickerOutcome with a scenario that locks models (MP-07, MP-08)", () => {
  const LOCKED_B8 = {
    deviceId: "monitor-b8",
    missingActions: ["defibrillate", "analysisStarted"],
  };

  it("MP-08 gives a locked model what it lacks and every other model nothing", async () => {
    const outcome = await outcomeOf(fiveModels([LOCKED_B8]));

    expect(outcome.kind).toBe("ready");
    if (outcome.kind === "ready") {
      expect(
        outcome.devices.map((device) => [device.definition.manifest.id, device.missingActions]),
      ).toEqual([
        ["monitor-l15", []],
        ["monitor-c3", []],
        ["monitor-b8", ["defibrillate", "analysisStarted"]],
        ["monitor-d3", []],
        ["monitor-g1", []],
      ]);
    }
  });

  it("MP-08 a locked model keeps its place in the list", async () => {
    const outcome = await outcomeOf(fiveModels([LOCKED_B8]));

    expect(listedModels(outcome)).toEqual(ALL_MODELS);
  });
});

describe("MonitorG1 locked by a scenario that waits for a 12-lead", () => {
  const LOCKED_G1 = { deviceId: "monitor-g1", missingActions: ["twelveLeadAcquired"] };

  it("G1-PLT-061 MP-08 gives MonitorG1 the missing 12-lead and keeps it last", async () => {
    const outcome = await outcomeOf(fiveModels([LOCKED_G1]));

    expect(listedModels(outcome)).toEqual(ALL_MODELS);
    expect(
      outcome.kind === "ready"
        ? outcome.devices.map((device) => [device.definition.manifest.id, device.missingActions])
        : [],
    ).toEqual([
      ["monitor-l15", []],
      ["monitor-c3", []],
      ["monitor-b8", []],
      ["monitor-d3", []],
      ["monitor-g1", ["twelveLeadAcquired"]],
    ]);
  });
});

describe("loadPickerOutcome failures", () => {
  it("answers an invalid code with the failure invalidCode", async () => {
    const { services } = createTestServices({ devices: deviceRegistry });

    expect(await loadPickerOutcome("not a code", services)).toEqual({
      kind: "failed",
      error: "invalidCode",
    });
  });
});
