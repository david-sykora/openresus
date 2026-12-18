import type { MonitorC3SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { entryOf } from "../lookup.js";

/** The first values appear this long after the sensor is put on (C3-SPO-004, OQ-601). */
export const SPO2_READY_MS = 10_000;

/** SpO2 and PR are redrawn once per second (C3-SPO-002). */
export const SPO2_SECOND_MS = 1000;

/** A perfusion index below this is low perfusion, in percent (C3-SPO-009, OQ-603). */
export const LOW_PERFUSION_PERCENT = 0.3;

/** The pulse-signal bar is full at this perfusion index and above, in percent (C3-SPO-001, OQ-603). */
export const PULSE_BAR_FULL_PERCENT = 10;

/** The pleth peaks fill this share of the curve field, and this share with low perfusion (C3-SPO-005, OQ-603). */
export const PLETH_PEAK_SHARE = { normal: 0.7, low: 0.3 } as const;

/** The displayed ranges: SpO2 1 to 100 %, PR 25 to 240 per minute (C3-SPO-002, C3-SPO-003). */
export const SPO2_RANGE_PERCENT = { min: 1, max: 100 } as const;
export const PR_RANGE_PER_MIN = { min: 25, max: 240 } as const;

/** The averaging times of `oximetry.averaging` in seconds (C3-SPO-006, OQ-602). */
const AVERAGING_SECONDS: Readonly<Record<MonitorC3SetupProfile["oximetry"]["averaging"], number>> =
  {
    "2-4s": 3,
    "4-6s": 5,
    "8s": 8,
    "10s": 10,
    "12s": 12,
    "14s": 14,
    "16s": 16,
  };

/**
 * The averaging time of the profile.
 *
 * @param averaging - The profile value (`2-4s` is 3 s, `4-6s` is 5 s, `8s` to `16s` as written).
 * @returns The number of seconds, one value per second (C3-SPO-006).
 */
export function averagingSecondsOf(
  averaging: MonitorC3SetupProfile["oximetry"]["averaging"],
): number {
  return entryOf(AVERAGING_SECONDS, averaging);
}

/** One second of the server values; `undefined` while the patient has no pulse. */
export interface OximeterSample {
  readonly spo2: number | undefined;
  readonly pr: number | undefined;
}

/**
 * The server values of the oximeter at one moment: SpO2 and PR (the server `hr`) while the
 * oximeter measures a pulse (C3-SPO-014, C3-SPO-009).
 *
 * @param patient - The patient snapshot.
 * @returns The sample.
 */
export function sampleOf(patient: PatientSnapshot): OximeterSample {
  if (!patient.flags.pulsePresent) {
    return { spo2: undefined, pr: undefined };
  }
  return { spo2: patient.vitals.spo2 ?? undefined, pr: patient.vitals.hr ?? undefined };
}

/**
 * Adds one second to the averaging window.
 *
 * @param window - The samples of the last seconds, oldest first.
 * @param sample - The new sample.
 * @param seconds - The averaging time.
 * @returns The last `seconds` samples.
 */
export function withSample(
  window: readonly OximeterSample[],
  sample: OximeterSample,
  seconds: number,
): readonly OximeterSample[] {
  return [...window, sample].slice(-seconds);
}

function meanOf(values: readonly (number | undefined)[]): number | undefined {
  const defined = values.filter((value): value is number => value !== undefined);
  return defined.length === 0
    ? undefined
    : defined.reduce((sum, value) => sum + value, 0) / defined.length;
}

/** The displayed values of the two fields; `undefined` is the no-value bars. */
export interface OximeterValues {
  readonly spo2: number | undefined;
  readonly pr: number | undefined;
}

/**
 * The displayed SpO2 and PR: the mean of the window, SpO2 as an integer from 1 to 100 and PR from
 * 25 to 240; a value outside its range shows the bars. A pulse that is gone keeps the mean of the
 * seconds that still had one until the whole window is without a pulse (C3-SPO-002, C3-SPO-003,
 * C3-SPO-006, C3-SPO-009).
 *
 * @param window - The samples of the averaging time.
 * @returns The two values.
 */
export function averagedValues(window: readonly OximeterSample[]): OximeterValues {
  const spo2 = meanOf(window.map((sample) => sample.spo2));
  const pr = meanOf(window.map((sample) => sample.pr));
  const spo2Rounded = spo2 === undefined ? undefined : Math.round(spo2);
  const prRounded = pr === undefined ? undefined : Math.round(pr);
  return {
    spo2:
      spo2Rounded !== undefined &&
      spo2Rounded >= SPO2_RANGE_PERCENT.min &&
      spo2Rounded <= SPO2_RANGE_PERCENT.max
        ? spo2Rounded
        : undefined,
    pr:
      prRounded !== undefined &&
      prRounded >= PR_RANGE_PER_MIN.min &&
      prRounded <= PR_RANGE_PER_MIN.max
        ? prRounded
        : undefined,
  };
}

/**
 * How far the pulse-signal bar is filled: the perfusion index divided by 10 %, full at 10 % and
 * above (C3-SPO-001, OQ-603).
 *
 * @param perfusionIndex - The server perfusion index in percent, or `null`.
 * @returns A share from 0 to 1.
 */
export function pulseBarShare(perfusionIndex: number | null): number {
  return Math.min(Math.max((perfusionIndex ?? 0) / PULSE_BAR_FULL_PERCENT, 0), 1);
}

/**
 * Whether the perfusion is low: below a perfusion index of 0.3 % (C3-SPO-009, OQ-603).
 *
 * @param patient - The patient snapshot.
 * @returns `true` for low perfusion.
 */
export function isLowPerfusion(patient: PatientSnapshot): boolean {
  return (patient.vitals.perfusionIndex ?? 0) < LOW_PERFUSION_PERCENT;
}
