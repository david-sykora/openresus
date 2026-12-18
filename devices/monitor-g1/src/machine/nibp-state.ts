import type { NibpFailureKind, PatientSnapshot } from "@openresus/protocol";

/** The time between two steps of the cuff pressure in milliseconds (G1-NBP-004, G1-NBP-005). */
export const NIBP_STEP_MS = 50;

/** How much the cuff pressure rises in one step of the inflation, in mmHg (G1-NBP-004). */
export const NIBP_INFLATE_STEP_MMHG = 4;

/** The pressure at which the inflation ends and the deflation begins, in mmHg (G1-NBP-004). */
export const NIBP_INFLATE_TOP_MMHG = 168;

/** How much the cuff pressure falls in one step of the deflation, in mmHg (G1-NBP-005). */
export const NIBP_DEFLATE_STEP_MMHG = 3;

/** The pressure at or below which the deflation, and so the measurement, is complete, in mmHg (G1-NBP-005). */
export const NIBP_DEFLATE_END_MMHG = 60;

/** The cuff pressure that fills the whole cuff bar, in mmHg (G1-SCR-020). */
export const NIBP_BAR_SCALE_MMHG = 180;

/** The kind of the failure of a patient without a pulse (G1-NBP-011, OQ-2550). */
export const NIBP_NO_PULSE_FAILURE: NibpFailureKind = "weakPulse";

/** The kind of the failure of a cuff that is detached while a measurement runs (G1-NBP-015, OQ-2550). */
export const NIBP_CUFF_LOST_FAILURE: NibpFailureKind = "airLeak";

/** Whether `failNibpNow` clears the armed failure of the device, as any `nibpFailed` clears it at the server (OQ-2608). */
export const NIBP_FAIL_NOW_CONSUMES_ARMED = true;

/**
 * Whether a cuff detached during the cycle clears the armed failure: it does, so the device agrees
 * with the server, which clears its condition on every `nibpFailed` (G1-NBP-015,
 * OQ-2609).
 */
export const NIBP_CUFF_LOST_CONSUMES_ARMED = true;

/** Whether a measurement that reaches its end clears the armed failure: it does (G1-NBP-011 (b)). */
export const NIBP_END_CONSUMES_ARMED = true;

/** The phase of an NIBP measurement (05-nibp.md, "Phases"). */
export type NibpPhase = "idle" | "inflating" | "deflating" | "done" | "failed";

/** The result of a measurement: the pressures the screen shows and the device reports (G1-NBP-007). */
export interface NibpResult {
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
}

/** The state of NIBP: no measurement and no stored result at the start (G1-PWR-004). */
export interface NibpState {
  readonly phase: NibpPhase;
  /** The cuff pressure in mmHg while a measurement runs, otherwise 0 (G1-NBP-003, G1-NBP-007). */
  readonly cuffMmHg: number;
  /** The stored result; `undefined` before the first one and after a failure (G1-NBP-012). */
  readonly result: NibpResult | undefined;
  /** The failure the instructor armed for the next measurement that reaches its end (G1-NBP-011). */
  readonly armedFailure: NibpFailureKind | undefined;
}

/** A measurement that ended with a result (G1-NBP-007). */
export interface NibpMeasuredOutcome {
  readonly kind: "measured";
  readonly result: NibpResult;
}

/** A measurement that ended with a failure of the given kind (G1-NBP-011). */
export interface NibpFailedOutcome {
  readonly kind: "failed";
  readonly failure: NibpFailureKind;
}

/** How a measurement that reached its end ends (G1-NBP-007, G1-NBP-011). */
export type NibpOutcome = NibpMeasuredOutcome | NibpFailedOutcome;

/** The state of NIBP at the start of the device (G1-PWR-004, G1-NBP-010). */
export const IDLE_NIBP: NibpState = {
  phase: "idle",
  cuffMmHg: 0,
  result: undefined,
  armedFailure: undefined,
};

/**
 * Whether a measurement runs: the phase is `inflating` or `deflating` (G1-PLT-034).
 *
 * @param state - The state of NIBP.
 * @returns Whether the cuff is being inflated or deflated.
 */
export function isMeasuring(state: NibpState): boolean {
  return state.phase === "inflating" || state.phase === "deflating";
}

/**
 * A press of `Measure BP`: the phase becomes `inflating` with the cuff pressure 0. The stored
 * result stays (G1-NBP-003).
 *
 * @param state - The state before the start.
 * @returns The state of the first moment of the measurement.
 */
export function startedNibp(state: NibpState): NibpState {
  return { ...state, phase: "inflating", cuffMmHg: 0 };
}

/**
 * One step of the cuff pressure, 50 ms after the previous one (G1-NBP-004, G1-NBP-005): the
 * pressure rises by 4 mmHg until 168 mmHg and then falls by 3 mmHg until 60 mmHg or below.
 *
 * @param state - The state of a running measurement.
 * @returns The state after the step, or `undefined` when the deflation is complete.
 */
export function steppedNibp(state: NibpState): NibpState | undefined {
  if (state.phase === "inflating") {
    const raised = Math.min(state.cuffMmHg + NIBP_INFLATE_STEP_MMHG, NIBP_INFLATE_TOP_MMHG);
    return {
      ...state,
      phase: raised >= NIBP_INFLATE_TOP_MMHG ? "deflating" : "inflating",
      cuffMmHg: raised,
    };
  }
  const lowered = state.cuffMmHg - NIBP_DEFLATE_STEP_MMHG;
  return lowered <= NIBP_DEFLATE_END_MMHG ? undefined : { ...state, cuffMmHg: lowered };
}

/**
 * A cancelled measurement: the phase before the start, `done` with the stored result or `idle`
 * without one; the cuff pressure is 0 and the armed failure stays (G1-NBP-009).
 *
 * @param state - The state of a running measurement.
 * @returns The state after the cancel.
 */
export function cancelledNibp(state: NibpState): NibpState {
  return { ...state, phase: state.result === undefined ? "idle" : "done", cuffMmHg: 0 };
}

/**
 * A measurement that ended with a result: the phase `done`, the cuff pressure 0 (G1-NBP-007).
 *
 * @param state - The state of the measurement.
 * @param result - The result.
 * @returns The state with the result stored.
 */
export function measuredNibp(state: NibpState, result: NibpResult): NibpState {
  return { ...state, phase: "done", cuffMmHg: 0, result };
}

/**
 * A measurement that ended with a failure: the phase `failed`, no stored result, the cuff pressure
 * 0 (G1-NBP-012). A failure the instructor asked for or armed clears the armed failure; a cuff
 * that is detached does not (G1-NBP-015).
 *
 * @param state - The state of the measurement.
 * @param consumesArmed - Whether the armed failure is cleared.
 * @returns The state after the failure.
 */
export function failedNibp(state: NibpState, consumesArmed: boolean): NibpState {
  return {
    phase: "failed",
    cuffMmHg: 0,
    result: undefined,
    armedFailure: consumesArmed ? undefined : state.armedFailure,
  };
}

/**
 * The result of the patient at the end of a measurement: the snapshot, not a live value. The mean
 * is the snapshot `mean`, or round((systolic + 2 x diastolic) / 3) while it is `null` (G1-NBP-007,
 * OQ-2550).
 *
 * @param snapshot - The latest snapshot.
 * @returns The result, or `undefined` while the patient has no pressure to measure.
 */
export function resultOf(snapshot: PatientSnapshot | undefined): NibpResult | undefined {
  if (snapshot === undefined) {
    return undefined;
  }
  const { systolic, diastolic, mean } = snapshot.vitals;
  if (systolic === null || diastolic === null) {
    return undefined;
  }
  return {
    systolic: Math.round(systolic),
    diastolic: Math.round(diastolic),
    mean: Math.round(mean ?? (systolic + 2 * diastolic) / 3),
  };
}

/**
 * How a measurement that reached the end of its deflation ends (G1-NBP-011): an armed failure wins;
 * a patient without a pulse (the flag is off, or there is no pressure) fails as `weakPulse`;
 * otherwise the result is the snapshot.
 *
 * @param state - The state of the measurement.
 * @param snapshot - The latest snapshot.
 * @returns The result or the failure.
 */
export function outcomeOf(state: NibpState, snapshot: PatientSnapshot | undefined): NibpOutcome {
  if (state.armedFailure !== undefined) {
    return { kind: "failed", failure: state.armedFailure };
  }
  const result = snapshot?.flags.pulsePresent === true ? resultOf(snapshot) : undefined;
  return result === undefined
    ? { kind: "failed", failure: NIBP_NO_PULSE_FAILURE }
    : { kind: "measured", result };
}
