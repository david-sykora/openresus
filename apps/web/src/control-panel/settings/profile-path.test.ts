import { describe, expect, it } from "vitest";

import { isJsonObject } from "./json-value.js";
import { jsonEqual, readPath, writePath } from "./profile-path.js";

import type { JsonValue } from "./json-value.js";

const PROFILE: JsonValue = {
  alarms: { alarmVolume: 5 },
  aed: { energyProtocolJ: [150, 200, 360] },
  name: null,
};

describe("profile paths", () => {
  it("ST-05 reads a nested value and returns undefined for a missing segment", () => {
    expect(readPath(PROFILE, "alarms.alarmVolume")).toBe(5);
    expect(readPath(PROFILE, "aed.energyProtocolJ")).toEqual([150, 200, 360]);
    expect(readPath(PROFILE, "name")).toBeNull();
    expect(readPath(PROFILE, "alarms.missing")).toBeUndefined();
    expect(readPath(PROFILE, "missing.deeper")).toBeUndefined();
    expect(readPath(PROFILE, "alarms.alarmVolume.deeper")).toBeUndefined();
  });

  it("ST-05 writes a value without changing the profile it came from", () => {
    const next = writePath(PROFILE, "alarms.alarmVolume", 7);
    expect(readPath(next, "alarms.alarmVolume")).toBe(7);
    expect(readPath(PROFILE, "alarms.alarmVolume")).toBe(5);
    expect(readPath(next, "aed.energyProtocolJ")).toEqual([150, 200, 360]);
  });

  it("ST-05 creates the missing objects on the way to a new value", () => {
    const next = writePath(PROFILE, "extra.deeper.value", true);
    expect(readPath(next, "extra.deeper.value")).toBe(true);
    expect(readPath(writePath(null, "a.b", 1), "a.b")).toBe(1);
  });

  it("compares values by content", () => {
    expect(jsonEqual(PROFILE, writePath(PROFILE, "alarms.alarmVolume", 5))).toBe(true);
    expect(jsonEqual(PROFILE, writePath(PROFILE, "alarms.alarmVolume", 6))).toBe(false);
    expect(jsonEqual([1, 2], [1, 2])).toBe(true);
    expect(jsonEqual([1, 2], [1, 3])).toBe(false);
    expect(jsonEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(jsonEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(jsonEqual({ a: 1 }, { b: 1 })).toBe(false);
    expect(jsonEqual(null, null)).toBe(true);
    expect(jsonEqual(null, undefined)).toBe(false);
    expect(jsonEqual([], {})).toBe(false);
  });

  it("ST-05 tells an object from an array and from null", () => {
    expect(isJsonObject({})).toBe(true);
    expect(isJsonObject([])).toBe(false);
    expect(isJsonObject(null)).toBe(false);
    expect(isJsonObject("text")).toBe(false);
  });
});
