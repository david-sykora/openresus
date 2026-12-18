import { describe, expect, it } from "vitest";

import { SessionDeviceSchema } from "@openresus/protocol";

import { deviceRegistry } from "../../devices/registry.js";
import { pumpDefinition } from "./fake-registry.test-support.js";
import { isCodeFoldable, isCodeFolded, monitorOverview } from "./monitor-overview.js";

const FIRST = SessionDeviceSchema.parse({
  deviceInstanceId: "323e4567-e89b-82d3-a456-426614174002",
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
});
const SECOND = SessionDeviceSchema.parse({
  ...FIRST,
  deviceInstanceId: "323e4567-e89b-82d3-a456-426614174003",
});

describe("monitor overview", () => {
  it("counts no monitor for an empty session", () => {
    expect(monitorOverview([], deviceRegistry)).toEqual({ monitors: [], connected: 0, lost: 0 });
  });

  it("keeps the monitors in join order and counts the connected and the lost ones", () => {
    const lost = { ...SECOND, connected: false };
    const overview = monitorOverview([FIRST, lost], deviceRegistry);
    expect(overview.monitors).toEqual([FIRST, lost]);
    expect(overview.connected).toBe(1);
    expect(overview.lost).toBe(1);
  });

  it("leaves out a device whose model is not a monitor", () => {
    const overview = monitorOverview([FIRST], [pumpDefinition()]);
    expect(overview.monitors).toEqual([]);
  });
});

describe("SX-09 code fold", () => {
  const one = { monitors: [FIRST], connected: 1, lost: 0 };

  it("SX-09 folds the code while a monitor is connected and none is lost", () => {
    expect(isCodeFolded(one, false)).toBe(true);
  });

  it("SX-09 keeps the code unfolded when the user unfolded it", () => {
    expect(isCodeFolded(one, true)).toBe(false);
  });

  it("SX-09 unfolds the code by itself when a monitor is lost", () => {
    expect(isCodeFolded({ monitors: [FIRST, SECOND], connected: 1, lost: 1 }, false)).toBe(false);
  });

  it("SX-09 unfolds the code when no monitor is connected any more or none joined", () => {
    expect(isCodeFolded({ monitors: [FIRST], connected: 0, lost: 1 }, false)).toBe(false);
    expect(isCodeFolded({ monitors: [], connected: 0, lost: 0 }, false)).toBe(false);
  });
});

describe("SX-09 fold toggle", () => {
  it("SX-09 can fold the block only while a monitor is connected and none is lost", () => {
    expect(isCodeFoldable({ monitors: [FIRST], connected: 1, lost: 0 })).toBe(true);
    expect(isCodeFoldable({ monitors: [FIRST, SECOND], connected: 1, lost: 1 })).toBe(false);
    expect(isCodeFoldable({ monitors: [FIRST], connected: 0, lost: 1 })).toBe(false);
    expect(isCodeFoldable({ monitors: [], connected: 0, lost: 0 })).toBe(false);
  });
});
