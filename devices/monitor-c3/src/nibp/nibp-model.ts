import { MonitorC3SetupProfileSchema } from "@openresus/protocol";
import type { MonitorC3SetupProfile, NibpFailureKind } from "@openresus/protocol";

import type { TechnicalKey } from "../messages/message-keys.js";

/** The patient mode of the NIBP user interface (C3-NBP-005). */
export type NibpPatientMode = MonitorC3SetupProfile["nibp"]["initialPatient"];

/** The patient modes in the order `Mode` steps through them (C3-NBP-005). */
export const NIBP_PATIENT_MODES: readonly NibpPatientMode[] = ["adult", "child", "neonate"];

/** An interval of the automatic measurement in minutes (C3-SET-070). */
export type NibpIntervalMin = MonitorC3SetupProfile["nibp"]["autoIntervalMin"];

/** The intervals `Interv.` steps through (C3-NBP-014): the choices of the setup field `nibp.autoIntervalMin`. */
export const NIBP_INTERVALS: readonly NibpIntervalMin[] =
  MonitorC3SetupProfileSchema.shape.nibp.shape.autoIntervalMin.def.values;

/** The user interface: closed, or open in the large or the trend view (13-statechart, region `nibp`, part `ui`). */
export type NibpUiView = "closed" | "large" | "trend";

/** The part `meas` of the region `nibp` (13-statechart). */
export type NibpMeas = "idle" | "initialEdit" | "inflate" | "deflate" | "noCuff" | "lockout";

/** The part `interval` of the region `nibp` (13-statechart). */
export type NibpIntervalState = "off" | "armed" | "running" | "counting";

/** Who started the running measurement (13-statechart, `measureKind`). */
export type NibpMeasureKind = "manual" | "auto";

/** The quality of a result: the filled stars of three (C3-NBP-020). */
export type NibpStars = 2 | 3;

/** One result of this mission (C3-NBP-010, C3-NBP-021). */
export interface NibpResult {
  readonly systolic: number;
  readonly diastolic: number;
  /** The displayed MAP (C3-NBP-010). */
  readonly mean: number;
  readonly stars: NibpStars;
  /** The wall clock time of the result since the epoch; `Last:` shows it as `H:MM` (C3-NBP-010). */
  readonly wallEpochMs: number;
}

/**
 * The run of the cuff pressure of the measurement that is going on: the bar rises from
 * `inflateFrom` to the peak and falls from `deflateFrom` to 0 (C3-NBP-008, C3-NBP-009). The
 * pressure at a time is a pure function of the run and the time ({@link cuffPressureAt}).
 */
export interface CuffRun {
  /** The time at which the bar starts to rise: 0.1 s after `Start` (C3-NBP-007). */
  readonly inflateFrom: number;
  readonly inflateMs: number;
  readonly deflateMs: number;
  /** The initial pressure the bar rises to, in mmHg. */
  readonly peakMmHg: number;
  /** The time at which the bar starts to fall; `undefined` while it rises. */
  readonly deflateFrom: number | undefined;
}

/** The NIBP technical texts that are on the status/alarm line because of the NIBP (C3-NBP-022). */
export type NibpTextKey = Extract<
  TechnicalKey,
  | "nibpWeakSignal"
  | "nibpNoisySignal"
  | "nibpMeasurementFailed"
  | "nibpCuffOverpressure"
  | "nibpInflatingImpossible"
  | "nibpNoSignal"
  | "nibpAutoFailed"
>;

/** Everything the region `nibp` remembers for a mission (13-statechart, region `nibp`, context). */
export interface NibpState {
  readonly ui: NibpUiView;
  readonly meas: NibpMeas;
  readonly interval: NibpIntervalState;
  readonly patientMode: NibpPatientMode;
  /** The initial pressure of the next measurement in mmHg. */
  readonly initialPressureMmHg: number;
  readonly intervalMin: NibpIntervalMin;
  /** The user interface was opened in this mission: `Auto` is preselected at the first opening only (C3-NBP-015). */
  readonly opened: boolean;
  readonly measureKind: NibpMeasureKind;
  /** The clock time at which the last automatic measurement started (C3-NBP-014). */
  readonly lastAutoStartAt: number;
  readonly cuff: CuffRun | undefined;
  /** What the field and the large view show; `undefined` shows the dashes after a failure or without a result (C3-NBP-018, OQ-624, OQ-766). */
  readonly shown: NibpResult | undefined;
  /** The last five results, newest first (C3-NBP-003). */
  readonly results: readonly NibpResult[];
  /** The seconds to the next automatic measurement; `undefined` shows `--:--` (C3-NBP-014). */
  readonly countdownSec: number | undefined;
  /** The alarm slot of the field shows the clock now and the alarm-off symbol next; the clock shows first (C3-NBP-016, OQ-766). */
  readonly clockShown: boolean;
  /** The texts of the NIBP that are on the status/alarm line. */
  readonly texts: readonly NibpTextKey[];
}

/** How many results the trend view lists (C3-NBP-003). */
export const NIBP_TREND_ROWS = 5;

/** The range of the initial pressure of a patient mode in mmHg (C3-NBP-006). */
export interface PressureRange {
  readonly min: number;
  readonly max: number;
}

/** The ranges of the initial pressure by mode: Adult 120-280, Child 80-170, Neonate 60-140 (C3-NBP-006). */
export const INITIAL_PRESSURE_RANGES: Readonly<Record<NibpPatientMode, PressureRange>> = {
  adult: { min: 120, max: 280 },
  child: { min: 80, max: 170 },
  neonate: { min: 60, max: 140 },
};

/** The initial pressure steps by 10 mmHg (C3-NBP-006). */
export const INITIAL_PRESSURE_STEP_MMHG = 10;

/** The text of the status/alarm line for each instructor failure kind (C3-NBP-022, OQ-623). */
export const FAILURE_TEXTS: Readonly<Record<NibpFailureKind, NibpTextKey>> = {
  weakPulse: "nibpWeakSignal",
  motion: "nibpNoisySignal",
  timeOut: "nibpMeasurementFailed",
  overpressure: "nibpCuffOverpressure",
  airLeak: "nibpInflatingImpossible",
};

/**
 * The initial pressure the setup gives a patient mode (C3-SET-073, C3-SET-075, C3-SET-076).
 *
 * @param setup - The setup profile in force.
 * @param mode - The patient mode.
 * @returns The pressure in mmHg.
 */
export function setupPressureOf(setup: MonitorC3SetupProfile, mode: NibpPatientMode): number {
  switch (mode) {
    case "adult":
      return setup.nibp.initialPressureAdultMmHg;
    case "child":
      return setup.nibp.initialPressureChildMmHg;
    case "neonate":
      return setup.nibp.initialPressureNeonateMmHg;
  }
}

/**
 * The NIBP of a switch-on: no results, the patient mode and its initial pressure from the setup,
 * the interval from the setup, no interval mode yet (C3-NBP-029, C3-PWR-008).
 *
 * @param setup - The setup profile in force.
 * @returns The fresh state.
 */
export function freshNibp(setup: MonitorC3SetupProfile): NibpState {
  const patientMode = setup.nibp.initialPatient;
  return {
    ui: "closed",
    meas: "idle",
    interval: "off",
    patientMode,
    initialPressureMmHg: setupPressureOf(setup, patientMode),
    intervalMin: setup.nibp.autoIntervalMin,
    opened: false,
    measureKind: "manual",
    lastAutoStartAt: 0,
    cuff: undefined,
    shown: undefined,
    results: [],
    countdownSec: undefined,
    clockShown: true,
    texts: [],
  };
}

/** Whether a measurement is going on: the inflation, the deflation and the 1 s before the result; not the 3 s without a cuff (OQ-766). */
export function isMeasuring(state: NibpState): boolean {
  return state.meas === "inflate" || state.meas === "deflate";
}

/** Whether `Start` reads `Stop`: a measurement or the 3 s without a cuff (C3-NBP-004, C3-NBP-023). */
export function isStoppable(state: NibpState): boolean {
  return isMeasuring(state) || state.meas === "noCuff";
}

/** Whether the measurement softkeys are active: nothing runs and no lockout (C3-NBP-011). */
export function isSettable(state: NibpState): boolean {
  return state.meas === "idle" || state.meas === "initialEdit";
}
