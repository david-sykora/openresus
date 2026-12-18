import type { AlarmFacts } from "./alarm-facts.js";

/** The HR and the derived arrhythmia alarms arm after this long of continuously valid ECG (B8-ALM-050). */
export const ECG_ARMING_MS = 30_000;

/** The SpO2 and PR alarms arm after this long of continuously displayed SpO2 values (B8-ALM-051, OQ-1458). */
export const SPO2_ARMING_MS = 60_000;

/** What the arming of the alarms remembers; it starts fresh at every switch-on and after standby (B8-ALM-005, B8-ALM-202). */
export interface Arming {
  /** Since when the ECG has been valid without a break (B8-ALM-050); `undefined` while it is not valid. */
  readonly ecgValidSince: number | undefined;
  /** The ECG was valid at least once, which arms `Leads off` (B8-ALM-070, OQ-1262). */
  readonly ecgSeenValid: boolean;
  /** Since when SpO2 values have been displayed without a break (B8-ALM-051); `undefined` while none are. */
  readonly spo2ShownSince: number | undefined;
}

/** The arming at a switch-on: every criterion unmet (B8-ALM-005). */
export const FRESH_ARMING: Arming = {
  ecgValidSince: undefined,
  ecgSeenValid: false,
  spo2ShownSince: undefined,
};

/** Which alarm groups are armed (B8-ALM-050 to B8-ALM-054). */
export interface Armed {
  /** `Tachy`, `Brady` (basic and critical) and the derived arrhythmia alarms. */
  readonly hr: boolean;
  /** The SpO2 and PR(SpO2) alarms. */
  readonly spo2: boolean;
  /** The NIBP limit alarms. */
  readonly nibp: boolean;
  /** The T1 alarms. */
  readonly t1: boolean;
  /** The EtCO2, RR (CO2) and `Apnea (CO2)` alarms. */
  readonly co2: boolean;
}

/**
 * Brings the arming up to date with the facts of a moment: a criterion that holds keeps the time
 * it started, one that stops holding starts again from nothing (B8-ALM-050, B8-ALM-051).
 *
 * @param arming - The arming before.
 * @param facts - The facts of the moment.
 * @param nowMs - The time of the clock.
 * @returns The new arming.
 */
export function advanceArming(arming: Arming, facts: AlarmFacts, nowMs: number): Arming {
  return {
    ecgValidSince: facts.ecgValid ? (arming.ecgValidSince ?? nowMs) : undefined,
    ecgSeenValid: arming.ecgSeenValid || facts.ecgValid,
    spo2ShownSince: facts.spo2 === undefined ? undefined : (arming.spo2ShownSince ?? nowMs),
  };
}

function elapsed(since: number | undefined, limitMs: number, nowMs: number): boolean {
  return since !== undefined && nowMs >= since + limitMs;
}

/**
 * Which alarm groups are armed (B8-ALM-050 to B8-ALM-054): HR after 30 s of valid ECG, SpO2 after
 * 60 s of displayed values, NIBP once a measurement was started, T1 while a temperature is
 * displayed, CO2 as the CO2 channel says (B8-ALM-054).
 *
 * @param arming - The arming.
 * @param facts - The facts of the moment.
 * @param nowMs - The time of the clock.
 * @returns The armed groups.
 */
export function armedOf(arming: Arming, facts: AlarmFacts, nowMs: number): Armed {
  return {
    hr: elapsed(arming.ecgValidSince, ECG_ARMING_MS, nowMs),
    spo2: elapsed(arming.spo2ShownSince, SPO2_ARMING_MS, nowMs),
    nibp: facts.nibpStarted,
    t1: facts.t1 !== undefined,
    co2: facts.co2Armed,
  };
}

/**
 * The next time an arming criterion is met by the passing of time.
 *
 * @param arming - The arming.
 * @param nowMs - The time of the clock.
 * @returns A time after `nowMs`, or `undefined` for none.
 */
export function armingDeadline(arming: Arming, nowMs: number): number | undefined {
  const times = [
    arming.ecgValidSince === undefined ? undefined : arming.ecgValidSince + ECG_ARMING_MS,
    arming.spo2ShownSince === undefined ? undefined : arming.spo2ShownSince + SPO2_ARMING_MS,
  ].filter((time): time is number => time !== undefined && time > nowMs);
  return times.length === 0 ? undefined : Math.min(...times);
}
