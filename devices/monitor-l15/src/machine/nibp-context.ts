import type { Rng } from "@openresus/kernel";
import type { NibpFailureKind } from "@openresus/protocol";

import type { SetupProfile } from "../setup-profile.js";

/**
 * What the nibp region remembers (13-statechart, `nibp`, "Context"): the settings of the
 * measurement, the running measurement, the result the area shows and the armed failure.
 */

/** Whether a measurement was started by the key or the menu, or by the interval (`measureKind`). */
export type MeasureKind = "manual" | "auto";

/** The NIBP interval in minutes, or `off` (L15-SET-076, L15-NBP-005). */
export type NibpInterval = SetupProfile["monitoring"]["nibpIntervalMin"];

/** The initial inflation pressure in mmHg, 80 to 180 in steps of 20 (L15-SET-075, L15-NBP-003). */
export type InitialPressure = SetupProfile["monitoring"]["nibpInitialPressureMmHg"];

/** A measurement that is running (`measureMs`, `measureKind`, the cuff curve of OQ-331). */
export interface NibpMeasure {
  readonly kind: MeasureKind;
  /** Clock time in milliseconds when the measurement began. */
  readonly startedAtMs: number;
  /** Duration in whole milliseconds, drawn from the seeded `Rng` at the start. */
  readonly durationMs: number;
  /** The pressure the cuff inflates to, in mmHg. */
  readonly targetMmHg: number;
  /** The pressure the cuff deflates to by the end of the measurement, in mmHg. */
  readonly endMmHg: number;
}

/** The result the area shows, as the device displayed it (L15-NBP-008, L15-SCR-036). */
export interface NibpResult {
  readonly systolic: number;
  readonly diastolic: number;
  /** MAP: diastolic + (systolic - diastolic) / 3, rounded. */
  readonly mean: number;
}

/** The context of the nibp region. */
export interface NibpContext {
  /** The seeded random source of the module, a fork of the `Rng` of the device. */
  readonly rng: Rng;
  /** The first inflation target in mmHg: the setup value or the menu's (NB13). */
  readonly initialPressureMmHg: InitialPressure;
  /** The systolic pressure of the last successful reading since power on; `undefined` before the first. */
  readonly lastSystolic: number | undefined;
  /** The interval between automatic measurements (NB10, NB11). */
  readonly interval: NibpInterval;
  /** Clock time in milliseconds when the next automatic measurement starts; `undefined` while no interval counts. */
  readonly dueAtMs: number | undefined;
  /** The measurement that is running; `undefined` when idle. */
  readonly measure: NibpMeasure | undefined;
  /** What the idle area shows; `undefined` shows dashes (before the first reading, after a failure or a `null` reading). */
  readonly lastResult: NibpResult | undefined;
  /** The failure the next completed measurement ends with (NB15); kept per device, also across power off. */
  readonly nextFailure: NibpFailureKind | undefined;
}

/**
 * The context of a NIBP module that has just been switched on: the settings come from the setup
 * profile (L15-SET-075, L15-SET-076), nothing is measured, and the armed failure is kept because the
 * server keeps it per device until a `nibpFailed` clears it (L15-NBP-006).
 *
 * @param setup - The setup profile in force.
 * @param rng - The random source of the module.
 * @param nextFailure - The failure that is armed.
 * @returns The context at power on.
 */
export function initialNibp(
  setup: SetupProfile,
  rng: Rng,
  nextFailure: NibpFailureKind | undefined,
): NibpContext {
  return {
    rng,
    initialPressureMmHg: setup.monitoring.nibpInitialPressureMmHg,
    lastSystolic: undefined,
    interval: setup.monitoring.nibpIntervalMin,
    dueAtMs: undefined,
    measure: undefined,
    lastResult: undefined,
    nextFailure,
  };
}
