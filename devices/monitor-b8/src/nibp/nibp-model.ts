import type { NibpFailureKind } from "@openresus/protocol";

import { holdAt } from "./nibp-cuff.js";

import type { MessageKey } from "../messages/message-catalogue.js";
import type { NibpSettings } from "./nibp-constants.js";
import type { CuffRamp } from "./nibp-cuff.js";

/** The state of the NIBP measurement in the transition table of 04 (`idle`, `starting`, `inflating`, `deflating`, `venting`, `noCuff`). */
export type NibpPhase = "idle" | "starting" | "inflating" | "deflating" | "venting" | "noCuff";

/** How a measurement was started: by the key or the menu, by NIBP Auto or by STAT (B8-NBP-005). */
export type NibpStartMode = "manual" | "auto" | "stat";

/** How a measurement ended: the facts the NIBP alarms read. */
export type NibpEndKind = "result" | "pulseless" | "failed" | "cancelled" | "cuffLoose";

/** The window messages of NIBP (B8-NBP-009, B8-MSG-016). */
export type NibpMessageKey = Extract<
  MessageKey,
  | "nibpWeakPulsation"
  | "nibpArtifacts"
  | "nibpLongMeasTime"
  | "nibpCuffOverpress"
  | "nibpAirLeakage"
  | "nibpCuffLoose"
>;

/** What the running measurement remembers between its steps. */
export interface NibpRun {
  /** The pressure the inflation goes to. */
  readonly targetMmHg: number;
  /** The pressure of the step that is held; 0 before the first step. */
  readonly stepMmHg: number;
  /** The pressure the cuff re-inflates to once, after the first step (B8-NBP-024); `undefined` for no search. */
  readonly searchMmHg: number | undefined;
  /** The cuff is rising to {@link NibpRun.searchMmHg} now. */
  readonly reinflating: boolean;
}

/** The values of a result, as displayed (B8-NBP-027). */
export interface NibpValues {
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
  /** The clock time of the result; the window shows it as `H:MM` (B8-NBP-005). */
  readonly atMs: number;
  /** How the measurement was started. */
  readonly mode: NibpStartMode;
}

/** How the last measurement ended and when. */
export interface NibpEnd {
  readonly kind: NibpEndKind;
  /** The failure kind of an `failed` end. */
  readonly failure: NibpFailureKind | undefined;
  /** The clock time of the end. */
  readonly atMs: number;
}

/** NIBP Auto: the time of the last automatic start and of the next scheduled one (B8-NBP-007, B8-NBP-041). */
export interface NibpAuto {
  readonly lastStartAt: number;
  readonly dueAt: number;
}

/** STAT: the time it started and the time of the next STAT start (B8-NBP-050). */
export interface NibpStat {
  readonly startedAt: number;
  /** The clock time of the next STAT start; `undefined` while none is waiting. */
  readonly gapAt: number | undefined;
}

/** Everything the NIBP measurement remembers; it starts fresh at every switch-on (B8-NBP-045, B8-PWR-006). */
export interface NibpState {
  readonly phase: NibpPhase;
  /** The start mode of the running measurement, or of the last one. */
  readonly mode: NibpStartMode;
  readonly run: NibpRun | undefined;
  /** The movement of the cuff pressure; the pressure at a time is a function of it. */
  readonly cuff: CuffRamp;
  /** The clock time of the next event of the measurement (pump start, end of the inflation or of a step, empty cuff, `Cuff loose`). */
  readonly eventAt: number | undefined;
  /** The last result; it stays through failures, cancels and `Cuff loose`. */
  readonly lastResult: NibpValues | undefined;
  /** The window shows `---/---` (before the first result and after a failure or a pulseless snapshot, B8-NBP-004). */
  readonly dashes: boolean;
  readonly message: NibpMessageKey | undefined;
  readonly lastEnd: NibpEnd | undefined;
  /** The clock time at which the cuff last reached 0 or a measurement ended without venting (B8-NBP-042). */
  readonly endedAt: number | undefined;
  /** The systolic of the last result, which sets the next target (B8-NBP-022); `undefined` again after a change of the initial pressure. */
  readonly previousSystolic: number | undefined;
  /** A measurement was started since switch-on (B8-ALM-052). */
  readonly started: boolean;
  readonly auto: NibpAuto | undefined;
  readonly stat: NibpStat | undefined;
  /** A start kept during venting; it enters `starting` in the frame the cuff reaches 0. */
  readonly pending: NibpStartMode | undefined;
}

/** The NIBP of a switch-on: no result, no cycle, no STAT, nothing running (B8-NBP-045, B8-PWR-006). */
export const FRESH_NIBP: NibpState = {
  phase: "idle",
  mode: "manual",
  run: undefined,
  cuff: holdAt(0, 0),
  eventAt: undefined,
  lastResult: undefined,
  dashes: true,
  message: undefined,
  lastEnd: undefined,
  endedAt: undefined,
  previousSystolic: undefined,
  started: false,
  auto: undefined,
  stat: undefined,
  pending: undefined,
};

/** The phases of a running measurement: the keys read `NIBP Cancel` (B8-NBP-010). */
const MEASURING_PHASES: ReadonlySet<NibpPhase> = new Set([
  "starting",
  "noCuff",
  "inflating",
  "deflating",
]);

/**
 * Whether a measurement runs: from its start to its result, failure, cancel or `Cuff loose`. The
 * venting that follows belongs to no measurement.
 *
 * @param state - The NIBP state.
 * @returns `true` while the keys read `NIBP Cancel`.
 */
export function isMeasuring(state: NibpState): boolean {
  return MEASURING_PHASES.has(state.phase);
}

/** A systolic and a diastolic pressure of the patient in mmHg. */
export interface PressurePair {
  readonly systolic: number;
  readonly diastolic: number;
}

/** What a step reads of the patient: the cuff and the server values (04, "Server interface"). */
export interface NibpPatient {
  /** The cuff is on the patient (`attachments.nibpCuff`). */
  readonly cuffOn: boolean;
  /** The server heart rate; `undefined` while null. */
  readonly hr: number | undefined;
  readonly systolic: number | undefined;
  readonly diastolic: number | undefined;
  readonly mean: number | undefined;
}

/** What a step looks at besides the state: the NIBP settings in force, the patient and the local time. */
export interface NibpInput {
  readonly settings: NibpSettings;
  readonly patient: NibpPatient;
  /** The local time of day minus the session clock in ms: the cycle grid follows the local time (B8-NBP-041). */
  readonly localOffsetMs: number;
}
