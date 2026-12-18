import type { PacingResponse } from "../attachments.js";

/**
 * The rhythm under the pacing in a case. The tests of each package build it from their own
 * fixtures: `asystole`, `pea` and `fibrillation` have no output, `sinusBradycardia` is a perfusing
 * rhythm slower than the pacing rate.
 */
export type PacingPulseRhythm = "asystole" | "pea" | "fibrillation" | "sinusBradycardia";

/** What the device reports about its pacing in a case (the `pacingChanged` action, pacing on, not paused). */
export interface PacingPulseDemand {
  /** Pacing rate in pulses per minute (ppm), above the rate of the rhythm. */
  readonly rateBpm: number;
  /** Pacing current in milliamperes (mA). */
  readonly currentMa: number;
}

/** The part of the expected snapshot a case states: the pulse flag and the numbers that depend on it. */
export interface PacingPulseExpectation {
  /** `flags.pulsePresent` of the snapshot. */
  readonly pulsePresent: boolean;
  /** `vitals.spo2` in percent (%), or `null` without a pulse. */
  readonly spo2: number | null;
  /** `vitals.systolic` in mmHg, or `null` without a pulse. */
  readonly systolic: number | null;
  /** `vitals.diastolic` in mmHg, or `null` without a pulse. */
  readonly diastolic: number | null;
  /** `vitals.mean` in mmHg, or `null` without a pulse. */
  readonly mean: number | null;
}

/** One case of the pacing pulse rule (PM-03) and of the pulses drawn from it (PM-04). */
export interface PacingPulseCase {
  /** What the case is, as a short phrase for test names. */
  readonly name: string;
  /** The rhythm under the pacing. */
  readonly rhythm: PacingPulseRhythm;
  /** How the patient responds to pacing, as the session starts with it. */
  readonly pacingResponse: PacingResponse;
  /** Whether the instructor switches mechanical capture on while the rhythm runs. */
  readonly switchedOn: boolean;
  /** What the device reports: it captures the heart (current above the threshold, rate above the rhythm). */
  readonly pacing: PacingPulseDemand;
  /** The snapshot the model must give. */
  readonly expected: PacingPulseExpectation;
}

/** Pacing that captures a heart with the threshold of the cases (70 mA): 70 ppm at 80 mA. */
const CAPTURING: PacingPulseDemand = { rateBpm: 70, currentMa: 80 };

/** Numbers of a pulse that follows the paced vitals 90/55 mmHg and 94 %; the mean is round((90 + 2 * 55) / 3). */
const PACED_PULSE: PacingPulseExpectation = {
  pulsePresent: true,
  spo2: 94,
  systolic: 90,
  diastolic: 55,
  mean: 67,
};

/** Numbers of a snapshot without a pulse: SpO2 and the blood pressure are `null`. */
const NO_PULSE: PacingPulseExpectation = {
  pulsePresent: false,
  spo2: null,
  systolic: null,
  diastolic: null,
  mean: null,
};

/** The pacing response of the cases that do not say otherwise. */
const RESPONSE: PacingResponse = {
  captureThresholdMa: 70,
  mechanicalCapture: true,
  pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
};

/** One case with {@link RESPONSE} and {@link CAPTURING}; `overrides` says what differs. */
function pulseCase(
  name: string,
  rhythm: PacingPulseRhythm,
  expected: PacingPulseExpectation,
  overrides: Partial<PacingPulseCase> = {},
): PacingPulseCase {
  return {
    name,
    rhythm,
    pacingResponse: RESPONSE,
    switchedOn: false,
    pacing: CAPTURING,
    expected,
    ...overrides,
  };
}

/**
 * The cases of the pacing pulse rule, as plain data both the patient model and the waveform
 * tests read (the two packages must not import each other). The patient model gives each case's
 * snapshot; the waveforms draw paced pleth and pressure pulses exactly when `expected.pulsePresent`.
 *
 * @returns A fresh list; no test shares it.
 */
export function pacingPulseCases(): readonly PacingPulseCase[] {
  const switchedOn = { switchedOn: true };
  return [
    pulseCase("asystole with the default", "asystole", NO_PULSE),
    pulseCase("asystole with mechanical capture switched on", "asystole", PACED_PULSE, switchedOn),
    pulseCase("PEA with the default", "pea", NO_PULSE),
    pulseCase("PEA with mechanical capture switched on", "pea", PACED_PULSE, switchedOn),
    pulseCase(
      "ventricular fibrillation with mechanical capture switched on",
      "fibrillation",
      NO_PULSE,
      switchedOn,
    ),
    pulseCase("sinus bradycardia with capture", "sinusBradycardia", PACED_PULSE),
    pulseCase("capture without mechanical capture", "sinusBradycardia", NO_PULSE, {
      pacingResponse: { ...RESPONSE, mechanicalCapture: false },
    }),
    pulseCase("paced systolic below the pulse threshold", "pea", NO_PULSE, {
      switchedOn: true,
      pacingResponse: { ...RESPONSE, pacedVitals: { systolic: 49, diastolic: 30, spo2: 90 } },
    }),
  ];
}
