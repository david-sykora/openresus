import { describe, expect, it } from "vitest";

import {
  BEAT_INTERVAL_MS,
  VENTILATION_PAUSE_MS,
  patientSizeOf,
  patternOf,
} from "./metronome-pattern.js";

describe("MonitorD3 metronome patterns", () => {
  it("D3-CPR-003 D3-CPR-004 OQ-2306 the beats follow every 545 ms (110 per minute); the pause is 8.6 s with 30:2 and 4.545 s with 15:2", () => {
    expect(BEAT_INTERVAL_MS).toBe(545);
    expect(VENTILATION_PAUSE_MS).toEqual({ "30:2": 8600, "15:2": 4545 });
  });

  it.each([
    ["30:2", { kind: "ratio", ratio: "30:2", compressions: 30 }],
    ["15:2", { kind: "ratio", ratio: "15:2", compressions: 15 }],
    ["compressionOnly", { kind: "continuous" }],
  ] as const)(
    "D3-CPR-002 D3-SET-458 D3-SET-459 the setup value %s gives its pattern",
    (mode, pattern) => {
      expect(patternOf(mode)).toEqual(pattern);
    },
  );

  it("D3-CPR-008 the patient is adult for Adu and child for Ped", () => {
    expect(patientSizeOf("adult")).toBe("adult");
    expect(patientSizeOf("pediatric")).toBe("child");
  });
});
