import { describe, expect, it } from "vitest";

import { toneOf } from "./vital-tone.js";

import type { VitalTone, VitalToneSource } from "./vital-tone.js";

const TONE_CASES: readonly (readonly [VitalToneSource, VitalTone])[] = [
  ["hr", "hr"],
  ["spo2", "spo2"],
  ["etco2", "co2"],
  ["nibp", "neutral"],
  ["rr", "neutral"],
  ["temperatureC", "neutral"],
];

describe("toneOf", () => {
  it.each(TONE_CASES)("maps %s to %s", (source, expected) => {
    expect(toneOf(source)).toBe(expected);
  });
});
