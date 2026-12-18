import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, SessionIdSchema } from "@openresus/protocol";
import type { MonitorConditionsView } from "@openresus/protocol";

import { SessionConditions } from "./device-conditions.js";
import { TEST_DEVICE_ID } from "./fixtures.test-support.js";
import { DeviceStateStore } from "./session-device-state.js";

const FIRST = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
const SECOND = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174002");
const NOTHING: MonitorConditionsView = { batteries: [] };
const SESSION = SessionIdSchema.parse("123e4567-e89b-42d3-a456-426614174000");

describe("SessionConditions", () => {
  it("starts with no condition and the override auto", () => {
    const conditions = new SessionConditions();

    expect(conditions.conditionsOf(FIRST)).toEqual(NOTHING);
    expect(conditions.pendingOverride()).toBe("auto");
    expect(conditions.replayFor(FIRST, TEST_DEVICE_ID)).toEqual([]);
  });

  it("changes one condition and leaves the others of that instance as they were", () => {
    const conditions = new SessionConditions();
    conditions.setBattery(FIRST, "well1", 20);
    conditions.setBattery(FIRST, "well2", 0);
    conditions.setAuxPower(FIRST, true);
    conditions.setTherapyCable(FIRST, false);

    expect(conditions.conditionsOf(FIRST)).toEqual({
      batteries: [
        { slot: "well1", level: 20 },
        { slot: "well2", level: 0 },
      ],
      mains: true,
      therapyCable: false,
    });
    conditions.setBattery(FIRST, "well1", "absent");
    expect(conditions.conditionsOf(FIRST).batteries).toEqual([
      { slot: "well1", level: "absent" },
      { slot: "well2", level: 0 },
    ]);
  });

  it("drops the conditions of an instance, not the override and not another instance", () => {
    const conditions = new SessionConditions();
    conditions.setAuxPower(FIRST, true);
    conditions.setAuxPower(SECOND, true);
    conditions.setPendingOverride("shock");
    conditions.drop(FIRST);
    conditions.drop(FIRST);

    expect(conditions.conditionsOf(FIRST)).toEqual(NOTHING);
    expect(conditions.conditionsOf(SECOND)).toEqual({ batteries: [], mains: true });
    expect(conditions.pendingOverride()).toBe("shock");
  });

  it("keeps the instances apart", () => {
    const conditions = new SessionConditions();
    conditions.setAuxPower(FIRST, true);

    expect(conditions.conditionsOf(SECOND)).toEqual(NOTHING);
  });

  it("replays only the conditions that were set, in the order well 1, well 2, auxiliary power, cable, override", () => {
    const conditions = new SessionConditions();
    conditions.setTherapyCable(SECOND, false);
    conditions.setBattery(SECOND, "well2", 64);
    conditions.setPendingOverride("noShock");

    expect(conditions.replayFor(SECOND, TEST_DEVICE_ID)).toEqual([
      { type: "setBattery", well: 2, levelPercent: 64 },
      { type: "setTherapyCable", connected: false },
      { type: "setNextAnalysisOverride", decision: "noShock" },
    ]);
    conditions.setBattery(SECOND, "well1", 5);
    conditions.setAuxPower(SECOND, false);
    expect(conditions.replayFor(SECOND, TEST_DEVICE_ID).map((command) => command.type)).toEqual([
      "setBattery",
      "setBattery",
      "setAuxPower",
      "setTherapyCable",
      "setNextAnalysisOverride",
    ]);
  });

  it("replays a value that equals the former default, because the instructor set it", () => {
    const conditions = new SessionConditions();
    conditions.setBattery(FIRST, "well1", 100);
    conditions.setAuxPower(FIRST, false);

    expect(conditions.replayFor(FIRST, TEST_DEVICE_ID)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 100 },
      { type: "setAuxPower", on: false },
    ]);
  });

  it("leaves the override out of the replay when it is auto", () => {
    const conditions = new SessionConditions();
    conditions.setPendingOverride("shock");
    conditions.setPendingOverride("auto");

    expect(conditions.replayFor(FIRST, TEST_DEVICE_ID)).toEqual([]);
  });

  it("shares the pending override between the instances", () => {
    const conditions = new SessionConditions();
    conditions.setPendingOverride("shock");

    const expected = [{ type: "setNextAnalysisOverride", decision: "shock" }];
    expect(conditions.replayFor(FIRST, TEST_DEVICE_ID)).toEqual(expected);
    expect(conditions.replayFor(SECOND, TEST_DEVICE_ID)).toEqual(expected);
  });
});

describe("DeviceStateStore", () => {
  it("gives one state per session and keeps it between calls", () => {
    const store = new DeviceStateStore();

    expect(store.forSession(SESSION)).toBe(store.forSession(SESSION));
  });

  it("forgets a session when it is cleared", () => {
    const store = new DeviceStateStore();
    store.forSession(SESSION).conditions.setAuxPower(FIRST, true);
    store.clear(SESSION);

    expect(store.forSession(SESSION).conditions.conditionsOf(FIRST)).toEqual(NOTHING);
  });
});

describe("SessionConditions NIBP failure", () => {
  it("keeps the armed failure per instance among the conditions of that instance", () => {
    const conditions = new SessionConditions();
    conditions.setNextNibpFailure(FIRST, "motion");
    conditions.setAuxPower(FIRST, true);

    expect(conditions.conditionsOf(FIRST)).toEqual({
      batteries: [],
      mains: true,
      nextNibpFailure: "motion",
    });
    expect(conditions.conditionsOf(SECOND)).toEqual(NOTHING);
  });

  it("keeps the last failure when it is armed twice and clears it with null", () => {
    const conditions = new SessionConditions();
    conditions.setNextNibpFailure(FIRST, "motion");
    conditions.setNextNibpFailure(FIRST, "airLeak");
    expect(conditions.conditionsOf(FIRST)).toEqual({
      batteries: [],
      nextNibpFailure: "airLeak",
    });

    conditions.setNextNibpFailure(FIRST, null);
    conditions.setNextNibpFailure(FIRST, null);

    expect(conditions.conditionsOf(FIRST)).toEqual(NOTHING);
    expect(conditions.replayFor(FIRST, TEST_DEVICE_ID)).toEqual([]);
  });

  it("does not let a later battery change bring a cleared failure back", () => {
    const conditions = new SessionConditions();
    conditions.setNextNibpFailure(FIRST, "timeOut");
    conditions.setNextNibpFailure(FIRST, null);

    conditions.setBattery(FIRST, "well1", 50);

    expect(conditions.conditionsOf(FIRST)).toEqual({ batteries: [{ slot: "well1", level: 50 }] });
  });

  it("replays the armed failure after the therapy cable and before the override", () => {
    const conditions = new SessionConditions();
    conditions.setPendingOverride("shock");
    conditions.setNextNibpFailure(FIRST, "weakPulse");
    conditions.setTherapyCable(FIRST, true);
    conditions.setBattery(FIRST, "well1", 70);
    conditions.setBattery(FIRST, "well2", "absent");
    conditions.setAuxPower(FIRST, false);

    expect(conditions.replayFor(FIRST, TEST_DEVICE_ID)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 70 },
      { type: "setBattery", well: 2, levelPercent: "absent" },
      { type: "setAuxPower", on: false },
      { type: "setTherapyCable", connected: true },
      { type: "setNextNibpFailure", kind: "weakPulse" },
      { type: "setNextAnalysisOverride", decision: "shock" },
    ]);
  });

  it("replays the armed failure of the instance only", () => {
    const conditions = new SessionConditions();
    conditions.setNextNibpFailure(FIRST, "overpressure");

    expect(conditions.replayFor(SECOND, TEST_DEVICE_ID)).toEqual([]);
  });

  it("drops the armed failure with the instance", () => {
    const conditions = new SessionConditions();
    conditions.setNextNibpFailure(FIRST, "motion");
    conditions.setNextNibpFailure(SECOND, "airLeak");

    conditions.drop(FIRST);

    expect(conditions.conditionsOf(FIRST)).toEqual(NOTHING);
    expect(conditions.conditionsOf(SECOND)).toEqual({
      batteries: [],
      nextNibpFailure: "airLeak",
    });
  });
});
