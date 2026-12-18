import { monitoredMachine } from "../monitoring/rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { ControlId } from "./events.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

/** The Manual state names of the therapy region that the tests tell apart. */
export type ManualStateName =
  | "idle"
  | "energySelect"
  | "charging"
  | "charged"
  | "disarming"
  | "discharge"
  | "energyDelivered"
  | "connectElectrodes"
  | "connectCable";

/** The charge time of 200 J in milliseconds (L15-MAN-012). */
export const CHARGE_200_MS = 5700;

/**
 * A device in Manual mode with the home screen showing and a patient with the pads on.
 *
 * @param overrides - Fields of the patient to change.
 * @param options - Options of the harness.
 * @returns The running machine in `manual.idle`.
 */
export function manualMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  return monitoredMachine(overrides, options);
}

/**
 * Whether the Manual mode is in a state.
 *
 * @param harness - The running machine.
 * @param name - A state of `therapy.manual`.
 * @returns True when the state is active.
 */
export function inManual(harness: Harness, name: ManualStateName): boolean {
  return snapshotOf(harness).matches({ on: { therapy: { manual: name } } });
}

/** The energy selected now, in joules. */
export function energyOf(harness: Harness): number {
  return snapshotOf(harness).context.settings.energyJ;
}

/** The number of shocks delivered. */
export function shocksOf(harness: Harness): number {
  return snapshotOf(harness).context.shockCount;
}

/** Presses and releases a control. */
export function tap(harness: Harness, control: ControlId): void {
  send(harness, { type: `press.${control}` });
  send(harness, { type: `release.${control}` });
}

/** Charges to the selected energy and lets the charge complete: the device is in `manual.charged`. */
export function chargeUp(harness: Harness, chargeMs: number = CHARGE_200_MS): void {
  tap(harness, "charge");
  harness.clock.advanceBy(chargeMs);
}

/** The tones the therapy started, without the power on tone of the boot. */
export function therapyTones(harness: Harness): readonly string[] {
  return harness.tones.filter((tone) => tone !== "tone-power-on");
}
