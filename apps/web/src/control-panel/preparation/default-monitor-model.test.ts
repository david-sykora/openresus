import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { DeviceId } from "@openresus/protocol";

import { deviceRegistry } from "../../devices/registry.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { defaultMonitorDeviceId, monitorModelIds } from "./default-monitor-model.js";
import { ensureAlsTrainingDefaults } from "./ensure-default-profile.js";
import { pumpDefinition, twoModelRegistry } from "./fake-registry.test-support.js";

const ALL_MONITORS: readonly DeviceId[] = [
  "monitor-l15",
  "monitor-c3",
  "monitor-b8",
  "monitor-d3",
  "monitor-g1",
];

describe("the monitor models of the registry (MP-09, MP-10)", () => {
  it("MP-10 lists the monitor models in registry order and leaves out other kinds", () => {
    expect(monitorModelIds([pumpDefinition(), ...twoModelRegistry()])).toHaveLength(
      twoModelRegistry().length,
    );
    expect(monitorModelIds(deviceRegistry)).toEqual(ALL_MONITORS);
    expect(monitorModelIds([])).toEqual([]);
    expect(monitorModelIds([pumpDefinition()])).toEqual([]);
  });

  it("the add-monitor sheet opens with the first entry of the registry whose kind is monitor", () => {
    expect(defaultMonitorDeviceId([pumpDefinition(), ...twoModelRegistry()])).toBe("monitor-l15");
    expect(defaultMonitorDeviceId(deviceRegistry)).toBe("monitor-l15");
    expect(defaultMonitorDeviceId([pumpDefinition()])).toBeUndefined();
    expect(defaultMonitorDeviceId([])).toBeUndefined();
  });
});

describe("the ALS training default of every monitor model (MP-10)", () => {
  function joined(
    defaultSetupProfiles: Readonly<Record<string, string>> = {},
  ): ReturnType<typeof createFakeInstructorClient> {
    return createFakeInstructorClient({
      clock: createFakeClock(0),
      startedAtMs: null,
      defaultSetupProfiles,
    });
  }

  it("MP-10 sends the default for every monitor model of the registry that has none", () => {
    const fake = joined();

    expect(ensureAlsTrainingDefaults(fake.client, new Set(), deviceRegistry)).toEqual(ALL_MONITORS);
    expect(fake.commands).toEqual(
      ALL_MONITORS.map((deviceId) => ({
        type: "setDefaultSetupProfile",
        deviceId,
        profileId: "als-training",
      })),
    );
  });

  it("MP-10 leaves a model that already has a default alone", () => {
    const fake = joined({ "monitor-c3": "factory", "monitor-d3": "als-training" });

    expect(ensureAlsTrainingDefaults(fake.client, new Set(), deviceRegistry)).toEqual([
      "monitor-l15",
      "monitor-b8",
      "monitor-g1",
    ]);
    expect(fake.commands).toEqual(
      ["monitor-l15", "monitor-b8", "monitor-g1"].map((deviceId) => ({
        type: "setDefaultSetupProfile",
        deviceId,
        profileId: "als-training",
      })),
    );
  });

  it("MP-10 sends nothing for a model this page sent it for already", () => {
    const fake = joined();

    expect(
      ensureAlsTrainingDefaults(fake.client, new Set<DeviceId>(ALL_MONITORS), deviceRegistry),
    ).toEqual([]);
    expect(
      ensureAlsTrainingDefaults(fake.client, new Set<DeviceId>(["monitor-l15"]), deviceRegistry),
    ).toEqual(["monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"]);
  });

  it("MP-10 sends nothing when the registry has no monitor", () => {
    const fake = joined();

    expect(ensureAlsTrainingDefaults(fake.client, new Set(), [pumpDefinition()])).toEqual([]);
    expect(fake.commands).toEqual([]);
  });
});
