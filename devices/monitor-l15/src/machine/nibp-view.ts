import type { MonitorL15NibpStatus } from "@openresus/protocol";

import { SECONDS_PER_MINUTE } from "./constants.js";
import { cuffPressureAt } from "./nibp-measure.js";

import type { NibpResult } from "./nibp-context.js";
import type { MachineSnapshot } from "./snapshot.js";

/**
 * What the screen needs to know about the NIBP module (13-statechart, `nibp`; 15-screen-catalogue,
 * SC-118 to SC-122) and what the status reports. Pure functions of the machine state and the time.
 */

/** The NIBP area as the machine derives it (L15-SCR-085). */
export interface NibpView {
  /** A measurement is running: the area shows the live cuff number only (SC-119). */
  readonly measuring: boolean;
  /** The live cuff number in mmHg while measuring; `undefined` otherwise. */
  readonly liveMmHg: number | undefined;
  /** The result the idle area shows (SC-118); `undefined` shows dashes (SC-120, SC-122). */
  readonly result: NibpResult | undefined;
  /** The `MM:SS` countdown to the next automatic measurement; `undefined` when none counts or while measuring (SC-121). */
  readonly countdown: string | undefined;
}

/**
 * The countdown as `MM:SS` (L15-SCR-085), rounded up to whole seconds so that it reads the full
 * interval at the start and `00:01` in the last second.
 *
 * @param remainingMs - Milliseconds to the next measurement; below 0 counts as 0.
 * @returns For example `04:30`.
 */
export function countdownText(remainingMs: number): string {
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/**
 * Whether a measurement is running (`nibp.module.measuring`).
 *
 * @param snapshot - The state of the machine.
 * @returns `true` while the NIBP LED is lit.
 */
export function nibpMeasuring(snapshot: MachineSnapshot): boolean {
  return snapshot.matches({ on: { nibp: { module: "measuring" } } });
}

/**
 * The NIBP area now.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - Session clock time in milliseconds.
 * @returns The live number, the result and the countdown the area shows.
 */
export function selectNibp(snapshot: MachineSnapshot, nowMs: number): NibpView {
  const { nibp } = snapshot.context;
  const { measure, dueAtMs } = nibp;
  if (measure !== undefined && nibpMeasuring(snapshot)) {
    return {
      measuring: true,
      liveMmHg: cuffPressureAt(measure, nowMs),
      result: undefined,
      countdown: undefined,
    };
  }
  const counting = snapshot.matches({ on: { nibp: { interval: "counting" } } });
  return {
    measuring: false,
    liveMmHg: undefined,
    result: nibp.lastResult,
    countdown: counting && dueAtMs !== undefined ? countdownText(dueAtMs - nowMs) : undefined,
  };
}

/**
 * The NIBP part of the status of the device.
 *
 * @param snapshot - The state of the machine, powered on.
 * @returns Whether a measurement runs and the interval.
 */
export function nibpStatusOf(snapshot: MachineSnapshot): MonitorL15NibpStatus {
  const { interval } = snapshot.context.nibp;
  return { measuring: nibpMeasuring(snapshot), intervalMin: interval === "off" ? null : interval };
}
