import { describe, expect, it } from "vitest";

import { MAX_PACING_CURRENT_MA, PacingResponseSchema } from "../attachments.js";
import { MAX_PACING_RATE_PPM, MIN_PACING_RATE_PPM } from "../device-action.js";
import { pacingPulseCases } from "./pacing-pulse-cases.test-support.js";

/** The pulse threshold of the patient model unless a scenario says otherwise (physiology.md). */
const PULSE_THRESHOLD_MMHG = 50;

describe("PM-04 the pacing pulse case table", () => {
  it("PM-04 names the eight cases of the specification once each", () => {
    expect(pacingPulseCases().map((pulseCase) => pulseCase.name)).toEqual([
      "asystole with the default",
      "asystole with mechanical capture switched on",
      "PEA with the default",
      "PEA with mechanical capture switched on",
      "ventricular fibrillation with mechanical capture switched on",
      "sinus bradycardia with capture",
      "capture without mechanical capture",
      "paced systolic below the pulse threshold",
    ]);
  });

  it("PM-04 gives a fresh table on every call", () => {
    expect(pacingPulseCases()).not.toBe(pacingPulseCases());
    expect(pacingPulseCases()).toEqual(pacingPulseCases());
  });

  it.each(pacingPulseCases().map((pulseCase) => [pulseCase.name, pulseCase] as const))(
    "PM-04 %s: the case is valid data",
    (_name, pulseCase) => {
      expect(PacingResponseSchema.safeParse(pulseCase.pacingResponse).success).toBe(true);
      expect(pulseCase.pacing.currentMa).toBeGreaterThanOrEqual(
        pulseCase.pacingResponse.captureThresholdMa,
      );
      expect(pulseCase.pacing.currentMa).toBeLessThanOrEqual(MAX_PACING_CURRENT_MA);
      expect(pulseCase.pacing.rateBpm).toBeGreaterThanOrEqual(MIN_PACING_RATE_PPM);
      expect(pulseCase.pacing.rateBpm).toBeLessThanOrEqual(MAX_PACING_RATE_PPM);
    },
  );

  it.each(pacingPulseCases().map((pulseCase) => [pulseCase.name, pulseCase] as const))(
    "PM-03 %s: the expected numbers follow the pulse rule",
    (_name, { rhythm, switchedOn, pacingResponse, expected }) => {
      const { systolic, diastolic, spo2 } = pacingResponse.pacedVitals;
      const mechanical =
        rhythm === "sinusBradycardia"
          ? pacingResponse.mechanicalCapture
          : switchedOn && rhythm !== "fibrillation";
      const pulse = mechanical && systolic >= PULSE_THRESHOLD_MMHG;

      expect(expected.pulsePresent).toBe(pulse);
      expect(expected.systolic).toBe(pulse ? systolic : null);
      expect(expected.diastolic).toBe(pulse ? diastolic : null);
      expect(expected.spo2).toBe(pulse ? spo2 : null);
      expect(expected.mean).toBe(pulse ? Math.round((systolic + 2 * diastolic) / 3) : null);
    },
  );

  it("PM-04 has cases with and without a pulse", () => {
    const flags = pacingPulseCases().map((pulseCase) => pulseCase.expected.pulsePresent);

    expect(flags).toContain(true);
    expect(flags).toContain(false);
  });
});
