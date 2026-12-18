import { describe, expect, it } from "vitest";

import { beforeSend } from "./mask-address.js";
import { ALLOWED_PROPERTY_KEYS, EXCLUDED_PROPERTY_KEYS } from "./property-allowlist.js";
import { MAX_MESSAGE_PROPERTIES, filterProperties, isSendableValue } from "./property-filter.js";

describe("the value rules", () => {
  it.each([
    true,
    false,
    0,
    -3.5,
    120,
    "monitor-l15",
    "scenario:als-adult:v2",
    "30:2",
    "A",
    "x".repeat(64),
  ])("AE-03 sends %j", (value) => {
    expect(isSendableValue(value)).toBe(true);
  });

  it.each([
    "",
    " ",
    "two words",
    "Dr. Novák",
    "-leading-dash",
    ".dot",
    "a/b",
    "x".repeat(65),
    "<script>",
    Number.NaN,
    Number.POSITIVE_INFINITY,
    null,
    undefined,
    [],
    ["a"],
    {},
    { a: 1 },
    Symbol("s"),
    10n,
  ])("AE-03 drops %s", (value) => {
    expect(isSendableValue(value)).toBe(false);
  });
});

describe("the property filter", () => {
  it("AE-03 keeps allowed keys with allowed values and drops everything else", () => {
    expect(
      filterProperties({
        rhythmId: "vf",
        rateBpm: 150,
        keepVitals: true,
        label: "Resuscitation of Mr. Novak",
        text: "free text",
        deviceInstanceId: "11111111-2222-3333-4444-555555555555",
        sessionCode: "K7M2QX",
        token: "secret",
        unknownKey: 1,
      }),
    ).toEqual({ keepVitals: true, rateBpm: 150, rhythmId: "vf" });
  });

  it("AE-02 AE-03 sends custom for the id of a custom setup profile, so the event is not cancelled", () => {
    const sent = filterProperties({
      profileId: "custom-00000010-0000-4000-8000-000000000001",
      deviceId: "monitor-l15",
    });
    expect(sent).toEqual({ deviceId: "monitor-l15", profileId: "custom" });
    expect(beforeSend("event", { url: "/control", data: sent })).not.toBe(false);
    expect(filterProperties({ profileId: "adult-icu" })).toEqual({ profileId: "adult-icu" });
  });

  it("AE-03 flattens one nested level with a dot and drops a level deeper than that", () => {
    expect(
      filterProperties({
        vitals: { hr: 120, spo2: 94, free: 1, nested: { hr: 1 } },
        flags: { motion: true },
        outcome: { kind: "rhythm", rhythmId: "sinus" },
      }),
    ).toEqual({
      "flags.motion": true,
      "outcome.kind": "rhythm",
      "outcome.rhythmId": "sinus",
      "vitals.hr": 120,
      "vitals.spo2": 94,
    });
  });

  it("AE-03 drops arrays, nulls and a value that is not an object", () => {
    expect(
      filterProperties({ value: { set: "limb3", off: ["V1", "V2"] }, scenarioId: null }),
    ).toEqual({
      "value.set": "limb3",
    });
    expect(filterProperties(undefined)).toEqual({});
    expect(filterProperties(null)).toEqual({});
    expect(filterProperties("text")).toEqual({});
    expect(filterProperties(["on"])).toEqual({});
  });

  it("AE-03 never takes the keys the sink adds itself from the message", () => {
    expect(
      filterProperties({ role: "instructor", trainingRef: "abc", count: 9, type: "x" }),
    ).toEqual({});
  });

  it("AE-03 returns the properties in the order of their keys", () => {
    const result = filterProperties({ rateBpm: 1, on: true, energyJ: 200, decision: "shock" });
    expect(Object.keys(result)).toEqual(["decision", "energyJ", "on", "rateBpm"]);
  });

  it("AE-03 keeps at most 17 properties, which leaves room for role, trainingRef and count within 20", () => {
    const everything = Object.fromEntries(
      ALLOWED_PROPERTY_KEYS.filter((key) => !key.includes(".")).map((key) => [key, 1]),
    );
    expect(Object.keys(everything).length).toBeGreaterThan(MAX_MESSAGE_PROPERTIES);
    expect(Object.keys(filterProperties(everything))).toHaveLength(MAX_MESSAGE_PROPERTIES);
    expect(MAX_MESSAGE_PROPERTIES + 3).toBe(20);
  });

  it("AE-03 decides every key once: no key is both allowed and excluded", () => {
    const both = ALLOWED_PROPERTY_KEYS.filter((key) => EXCLUDED_PROPERTY_KEYS.includes(key));
    expect(both).toEqual([]);
    expect(new Set(ALLOWED_PROPERTY_KEYS).size).toBe(ALLOWED_PROPERTY_KEYS.length);
    expect(new Set(EXCLUDED_PROPERTY_KEYS).size).toBe(EXCLUDED_PROPERTY_KEYS.length);
  });
});
