import { describe, expect, it } from "vitest";

import {
  frequencyAfterOverdrive,
  overdriveFrequency,
  steppedFrequency,
  steppedIntensity,
} from "./pacer-values.js";

describe("steppedIntensity", () => {
  it.each([
    [0, 10],
    [10, 15],
    [15, 20],
    [145, 150],
    [150, 150],
  ])("C3-PAC-020 one detent up from %i mA gives %i mA", (from, to) => {
    expect(steppedIntensity(from, 1)).toBe(to);
  });

  it.each([
    [150, 145],
    [15, 10],
    [10, 0],
    [0, 0],
  ])("C3-PAC-020 one detent down from %i mA gives %i mA", (from, to) => {
    expect(steppedIntensity(from, -1)).toBe(to);
  });
});

describe("steppedFrequency", () => {
  it.each([
    ["fix", 70, 1, 75],
    ["demand", 145, 1, 150],
    ["demand", 150, 1, 150],
    ["fix", 35, -1, 30],
    ["demand", 30, -1, 30],
  ] as const)(
    "C3-PAC-026 %s at %i /min and a detent of %i gives %i /min",
    (mode, from, delta, to) => {
      expect(steppedFrequency(from, delta, mode)).toBe(to);
    },
  );

  it.each([
    [299, 1, 300],
    [300, 1, 300],
    [31, -1, 30],
    [30, -1, 30],
    [150, 1, 151],
  ] as const)(
    "C3-PAC-026 OVERDRIVE at %i /min and a detent of %i gives %i /min",
    (from, delta, to) => {
      expect(steppedFrequency(from, delta, "overdrive")).toBe(to);
    },
  );
});

describe("overdriveFrequency", () => {
  it.each([
    [159, 145],
    [179, 165],
    [100, 90],
    [45, 35],
    [41, 30],
    [40, 30],
    [20, 30],
    [300, 290],
    [400, 300],
  ])("C3-PAC-033 the HR %i gives the frequency %i /min", (hr, expected) => {
    expect(overdriveFrequency(hr)).toBe(expected);
  });
});

describe("frequencyAfterOverdrive", () => {
  it.each([
    [163, 150],
    [300, 150],
    [150, 150],
    [149, 145],
    [133, 130],
    [34, 30],
    [30, 30],
  ])("C3-PAC-084 the frequency %i /min becomes %i /min", (from, to) => {
    expect(frequencyAfterOverdrive(from)).toBe(to);
  });
});
