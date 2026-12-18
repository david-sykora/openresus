import { describe, expect, it } from "vitest";

import { sinus } from "./pulse-fixtures.test-support.js";
import { PulsePacingSchema, pulseSourceOf } from "./pulse-input.js";

const PACING = {
  pulseTimesMs: [1000, 2000],
  currentMa: 80,
  captureThresholdMa: 70,
  mechanicalCapture: true,
} as const;

describe("PulsePacingSchema", () => {
  it("PM-04 accepts the pulse flag, true or false, and its absence", () => {
    expect(PulsePacingSchema.parse({ ...PACING, pulsePresent: true }).pulsePresent).toBe(true);
    expect(PulsePacingSchema.parse({ ...PACING, pulsePresent: false }).pulsePresent).toBe(false);
    expect(PulsePacingSchema.parse(PACING).pulsePresent).toBeUndefined();
  });

  it("PM-04 rejects a pulse flag that is not a boolean", () => {
    expect(PulsePacingSchema.safeParse({ ...PACING, pulsePresent: "yes" }).success).toBe(false);
    expect(PulsePacingSchema.safeParse({ ...PACING, pulsePresent: null }).success).toBe(false);
  });
});

describe("pulseSourceOf", () => {
  it("PM-04 hands the pulse flag on with the pacing", () => {
    const pacing = PulsePacingSchema.parse({ ...PACING, pulsePresent: false });

    expect(pulseSourceOf({ rhythm: sinus(), pacing }).pacing?.pulsePresent).toBe(false);
  });
});
