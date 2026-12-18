import type { DeviceAction, PatientSnapshot } from "@openresus/protocol";

import { createQrsDetector } from "../monitoring/qrs-detector.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { monitorL15Machine } from "./monitor-l15-machine.js";
import { CHARGE_200_MS, chargeUp, manualMachine, tap } from "./therapy-rig.test-support.js";

import type { QrsDetector } from "../monitoring/qrs-detector.js";
import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { SetupProfile } from "../setup-profile.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";
import type { LedId } from "./leds.js";

/** The QRS duration of the standard test patient in milliseconds. */
export const QRS_MS = 90;

/** The machine with the guard `pacerOn` provided as true: a pacer that is on without the pacer region running; `pacer-refusals.test.ts` tests the real pacer. */
export const PACING_MACHINE = monitorL15Machine.provide({ guards: { pacerOn: () => true } });

/** The time the message `Self-test passed` of the boot stays, in milliseconds (L15-PWR-011). */
const SELF_TEST_MESSAGE_MS = 3000;

/** A device in Manual mode, pads on, the message of the self-test gone. */
export function settledManual(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = manualMachine(overrides, options);
  harness.clock.advanceBy(SELF_TEST_MESSAGE_MS);
  return harness;
}

/** A device in Manual mode, pads on, Sync on. */
export function syncMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = settledManual(overrides, options);
  tap(harness, "sync");
  return harness;
}

/** A device in Sync mode, charged to the selected energy. */
export function chargedInSync(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = syncMachine(overrides, options);
  chargeUp(harness, CHARGE_200_MS);
  return harness;
}

/** The profile with the setup option "sync after shock" on (L15-SET-020). */
export function syncAfterShockProfile(base: SetupProfile): SetupProfile {
  return { ...base, manual: { ...base.manual, syncAfterShock: true } };
}

/** A QRS complex that begins `agoMs` before now and is reported now (the detector reports within 50 ms). */
export function qrs(harness: Harness, agoMs = 0): void {
  send(harness, { type: "qrs.detected", at: harness.clock.now() - agoMs, qrsMs: QRS_MS });
}

/** Whether Sync mode is on. */
export function syncIsOn(harness: Harness): boolean {
  return snapshotOf(harness).context.therapy.syncOn;
}

/** The `syncChanged` actions the device sent, as `on` flags in order. */
export function syncChanges(harness: Harness): readonly boolean[] {
  return harness.actions.flatMap((action: DeviceAction) =>
    action.type === "syncChanged" ? [action.on] : [],
  );
}

/** The `defibrillate` actions the device sent. */
export function shockActions(harness: Harness): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === "defibrillate");
}

/** Whether the machine is in the state `therapy.manual.charged.syncArmed`. */
export function isSyncArmed(harness: Harness): boolean {
  return snapshotOf(harness).matches({
    on: { therapy: { manual: { charged: "syncArmed" } } },
  });
}

/** Whether the machine is in the state `therapy.manual.syncDischarge`. */
export function inSyncDischarge(harness: Harness): boolean {
  return snapshotOf(harness).matches({ on: { therapy: { manual: "syncDischarge" } } });
}

/**
 * Feeds the QRS complexes of a patient's rhythm to the machine with the real detector, as the
 * runtime does, and returns the detector so that the test can stop it.
 */
export function detectFrom(
  harness: Harness,
  patient: () => PatientSnapshot | undefined,
): QrsDetector {
  return createQrsDetector({
    clock: harness.clock,
    patient,
    onQrs: (found) => {
      send(harness, { type: "qrs.detected", at: found.at, qrsMs: found.qrsMs });
    },
  });
}

/** Whether an LED of the front panel is lit now. */
export function ledIsLit(harness: Harness, id: LedId): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), id).lit;
}
