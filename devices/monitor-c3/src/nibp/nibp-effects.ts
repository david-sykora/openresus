import type {
  MonitorC3Mode,
  MonitorC3SetupProfile,
  NibpFailureKind,
  PatientSnapshot,
} from "@openresus/protocol";

import type { NibpState, NibpTextKey } from "./nibp-model.js";

/** A timer of the region `nibp`, by name (13-statechart, "Timers"). */
export type NibpTimerName =
  | "nibpInflate"
  | "nibpDeflate"
  | "nibpResult"
  | "nibpNoCuff"
  | "nibpLockout"
  | "nibpText"
  | "nibpSecond"
  | "nibpClock";

/** The timers of the region `nibp`: the machine cancels them with the mission (C3-PWR-027). */
export const NIBP_TIMER_NAMES: readonly NibpTimerName[] = [
  "nibpInflate",
  "nibpDeflate",
  "nibpResult",
  "nibpNoCuff",
  "nibpLockout",
  "nibpText",
  "nibpSecond",
  "nibpClock",
];

/** A timer starts, or restarts when it runs (`delayMs`), or stops (`undefined`). */
export interface NibpTimerEffect {
  readonly kind: "timer";
  readonly name: NibpTimerName;
  readonly delayMs: number | undefined;
}

/** A technical text is added to or removed from the status/alarm line (`msg+`, `msg-`). */
export interface NibpTextEffect {
  readonly kind: "text";
  readonly add: boolean;
  readonly key: NibpTextKey;
}

/** The device reports a result: `send:nibpMeasured` (NB08). */
export interface NibpMeasuredEffect {
  readonly kind: "measured";
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
}

/** The device reports an instructor failure: `send:nibpFailed` (NB09, NB10). */
export interface NibpFailedEffect {
  readonly kind: "failed";
  readonly failure: NibpFailureKind;
}

/** The device writes a line into the event log: `log:<text>` (NB08). */
export interface NibpLogEffect {
  readonly kind: "log";
  readonly text: string;
}

/** What a step of the region asks of the machine besides the new state. */
export type NibpEffect =
  NibpTimerEffect | NibpTextEffect | NibpMeasuredEffect | NibpFailedEffect | NibpLogEffect;

/** What a step looks at besides the state of the region and the event. */
export interface NibpInput {
  /** The clock time. */
  readonly nowMs: number;
  /** The wall clock time since the epoch: the time of day of a result (C3-NBP-010). */
  readonly wallEpochMs: number;
  /** The mode of the device: the user interface opens in monitoring mode only (C3-NBP-027). */
  readonly mode: MonitorC3Mode;
  /** The setup profile in force: the modes' pressures, `nibp.autoEnabled` and the duration profile. */
  readonly setup: MonitorC3SetupProfile;
  /** The cuff is on the patient (`attachments.nibpCuff`). */
  readonly cuffOn: boolean;
  /** The latest patient snapshot, or `undefined` before the first. */
  readonly patient: PatientSnapshot | undefined;
  /** The failure the instructor armed for the next completed measurement (13-statechart, `nibpNextFailure`). */
  readonly armed: NibpFailureKind | undefined;
}

/** The result of a step: the new state, the failure that is still armed and the effects, in order. */
export interface NibpStep {
  readonly state: NibpState;
  readonly armed: NibpFailureKind | undefined;
  readonly effects: readonly NibpEffect[];
}

/**
 * Starts a timer.
 *
 * @param name - The timer.
 * @param delayMs - The delay in milliseconds.
 * @returns The effect.
 */
export function startNibpTimer(name: NibpTimerName, delayMs: number): NibpTimerEffect {
  return { kind: "timer", name, delayMs };
}

/**
 * Stops a timer.
 *
 * @param name - The timer.
 * @returns The effect.
 */
export function stopNibpTimer(name: NibpTimerName): NibpTimerEffect {
  return { kind: "timer", name, delayMs: undefined };
}
