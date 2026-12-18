import type { NibpFailureKind } from "@openresus/protocol";

import { holdAt } from "./nibp-cuff.js";

import type { NibpCategory } from "./nibp-constants.js";
import type { CuffRamp } from "./nibp-cuff.js";
import type { NibpSettings } from "./nibp-settings.js";

/** The state of the NIBP measurement in the transition table of 04 (`idle`, `starting`, `inflating`, `deflating`, `venting`, `noCuff`). */
export type NibpPhase = "idle" | "starting" | "inflating" | "deflating" | "venting" | "noCuff";

/** The mode text of the block (D3-NBP-005): `Manual`, `Auto` or `STAT`. */
export type NibpModeText = "manual" | "auto" | "stat";

/** How a measurement ended: the facts the alarm system reads. */
export type NibpEndKind = "result" | "pulseless" | "failed" | "stopped" | "cuffLoose";

/** The technical conditions of the NIBP (D3-NBP-029, D3-NBP-041, D3-NBP-043, D3-NBP-044): the message keys of 12. */
export type NibpConditionKey =
  | "nibpLooseCuff"
  | "nibpMeasureFailed"
  | "nibpWeakSignal"
  | "nibpExcessiveMotion"
  | "nibpTimeOut"
  | "nibpResetForErr"
  | "nibpAirLeak";

/** What the running measurement remembers between its steps. */
export interface NibpRun {
  /** The pressure the inflation goes to. */
  readonly targetMmHg: number;
  /** The pressure of the step that is held; 0 before the first step. */
  readonly stepMmHg: number;
  /** The pressure the cuff re-inflates to once, after the first step (D3-NBP-022); `undefined` for no search. */
  readonly searchMmHg: number | undefined;
  /** The cuff is rising to {@link NibpRun.searchMmHg} now. */
  readonly reinflating: boolean;
}

/** The values of a result, as displayed (D3-NBP-026, D3-NBP-027). */
export interface NibpResult {
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
  /** The session time of the result; the block shows it as `HH:MM` (D3-NBP-001). */
  readonly atMs: number;
}

/** The technical condition that is active and since when; it stays until the next start (D3-NBP-042). */
export interface NibpCondition {
  readonly key: NibpConditionKey;
  readonly sinceMs: number;
}

/** How the last measurement ended and when. */
export interface NibpEnd {
  readonly kind: NibpEndKind;
  /** The kind of a `failed` end. */
  readonly failure: NibpFailureKind | undefined;
  readonly atMs: number;
}

/**
 * The interval series (D3-NBP-012 to D3-NBP-014, D3-NBP-052): the time of the last automatic start
 * and of the next one; paused while the device is in AED mode.
 */
export interface NibpSeries {
  /** The session time of the last automatic start (also a start that was skipped). */
  readonly lastStartAt: number;
  /** The session time of the next automatic start; unused while paused. */
  readonly dueAt: number;
  /** The session time AED mode was entered, or `undefined` while the series runs (D3-NBP-052). */
  readonly pausedAt: number | undefined;
}

/** STAT (D3-NBP-015): its start, the time of the next STAT start, and whether the 5 min are over. */
export interface NibpStat {
  readonly startedAt: number;
  /** The session time of the next STAT start; `undefined` while none is waiting. */
  readonly gapAt: number | undefined;
  /** The 5 min are over while a measurement runs: it completes, then STAT is off (NB16). */
  readonly ending: boolean;
}

/** Everything the NIBP measurement remembers; it starts fresh at every switch-on (D3-NBP-017, D3-PWR-090). */
export interface NibpState {
  readonly phase: NibpPhase;
  readonly run: NibpRun | undefined;
  /** The movement of the cuff pressure; the pressure at a time is a function of it. */
  readonly cuff: CuffRamp;
  /** The session time of the next event of the measurement (pump start, end of the inflation or of a step, empty cuff, loose cuff). */
  readonly eventAt: number | undefined;
  /** The last result; it stays through failures, stops and a loose cuff (D3-NBP-011, D3-NBP-043). */
  readonly lastResult: NibpResult | undefined;
  /** The three value positions show no value: before the first result and after a failure or a pulseless snapshot (D3-NBP-002, D3-NBP-029, D3-NBP-041). */
  readonly dashes: boolean;
  readonly condition: NibpCondition | undefined;
  readonly lastEnd: NibpEnd | undefined;
  readonly series: NibpSeries | undefined;
  readonly stat: NibpStat | undefined;
  /** A start kept during venting; it enters `starting` in the frame the cuff reaches 0. */
  readonly pending: boolean;
}

/** The NIBP of a switch-on: no result, no series, no STAT, nothing running (D3-NBP-017, D3-PWR-090). */
export const FRESH_NIBP: NibpState = {
  phase: "idle",
  run: undefined,
  cuff: holdAt(0, 0),
  eventAt: undefined,
  lastResult: undefined,
  dashes: true,
  condition: undefined,
  lastEnd: undefined,
  series: undefined,
  stat: undefined,
  pending: false,
};

/** The phases of a running measurement: the key stops it (D3-NBP-010). */
const MEASURING_PHASES: ReadonlySet<NibpPhase> = new Set([
  "starting",
  "noCuff",
  "inflating",
  "deflating",
]);

/**
 * Whether a measurement runs: from its start to its result, failure, stop or loose cuff. The
 * venting that follows belongs to no measurement.
 *
 * @param state - The NIBP state.
 * @returns `true` while a measurement runs.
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

/** What a step looks at besides the state: the NIBP settings in force, the category and the patient. */
export interface NibpInput {
  readonly settings: NibpSettings;
  readonly category: NibpCategory;
  readonly patient: NibpPatient;
}
