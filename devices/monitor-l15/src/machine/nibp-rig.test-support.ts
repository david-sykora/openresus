import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";
import type { DeviceAction, NibpFailureKind } from "@openresus/protocol";

import { monitoredMachine, showPatient } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { NIBP_READY_MS } from "./constants.js";
import { TEST_SEED, send, snapshotOf } from "./harness.test-support.js";
import { selectNibp } from "./nibp-view.js";
import { tap } from "./therapy-rig.test-support.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { SetupProfile } from "../setup-profile.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";
import type { NibpContext } from "./nibp-context.js";
import type { NibpView } from "./nibp-view.js";

/** The cuff is on the patient (NB03 and NB04 differ in this). */
export const CUFF_ON: PatientOverrides = { attachments: { nibpCuff: true } };

/** The time the message `Self-test passed` of the boot stays, in milliseconds (L15-PWR-011). */
const SELF_TEST_MESSAGE_MS = 3000;

/**
 * A random source for the machine whose NIBP fork always draws the same duration; the other
 * methods follow a seeded source.
 *
 * @param durationMs - The duration every NIBP measurement of the machine gets.
 * @returns The random source for the input of the machine.
 */
export function rngWithDuration(durationMs: number): Rng {
  const base = createSeededRng(TEST_SEED);
  const nibp: Rng = { ...rngDelegatingTo(base), int: () => durationMs };
  return { ...rngDelegatingTo(base), fork: () => nibp };
}

function rngDelegatingTo(base: Rng): Rng {
  return {
    next: () => base.next(),
    int: (min, max) => base.int(min, max),
    float: (min, max) => base.float(min, max),
    pick: (items) => base.pick(items),
    chance: (probability) => base.chance(probability),
    fork: (label) => base.fork(label),
  };
}

/** The factory profile with another NIBP interval and initial pressure. */
export function nibpProfile(monitoring: Partial<SetupProfile["monitoring"]>): SetupProfile {
  return { ...factoryProfile, monitoring: { ...factoryProfile.monitoring, ...monitoring } };
}

/**
 * A device in Manual mode with the cuff on the patient, the module self-test over and the
 * messages of the boot gone: the NIBP module is idle.
 *
 * @param overrides - Fields of the patient to change.
 * @param options - Options of the harness.
 * @returns The running machine with `nibp.module` idle.
 */
export function nibpMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = monitoredMachine({ ...CUFF_ON, ...overrides }, options);
  harness.clock.advanceBy(Math.max(NIBP_READY_MS, SELF_TEST_MESSAGE_MS));
  return harness;
}

/** The context of the nibp region. */
export function nibpOf(harness: Harness): NibpContext {
  return snapshotOf(harness).context.nibp;
}

/** Whether the NIBP module is in a state. */
export function moduleIs(harness: Harness, state: "initializing" | "idle" | "measuring"): boolean {
  return snapshotOf(harness).matches({ on: { nibp: { module: state } } });
}

/** Whether the interval is in a state. */
export function intervalIs(harness: Harness, state: "off" | "counting" | "suspended"): boolean {
  return snapshotOf(harness).matches({ on: { nibp: { interval: state } } });
}

/** The NIBP area as the machine derives it at the time of the fake clock. */
export function viewOf(harness: Harness): NibpView {
  return selectNibp(snapshotOf(harness), harness.clock.now());
}

/** Presses NIBP. */
export function pressNibp(harness: Harness): void {
  tap(harness, "nibp");
}

/** Starts a measurement with the key and returns its seeded duration. */
export function startMeasurement(harness: Harness): number {
  pressNibp(harness);
  return nibpOf(harness).measure?.durationMs ?? 0;
}

/** Lets the running measurement run to its end; nothing happens when none runs. */
export function finishMeasurement(harness: Harness): void {
  const { measure } = nibpOf(harness);
  if (measure !== undefined) {
    harness.clock.advanceBy(measure.startedAtMs + measure.durationMs - harness.clock.now());
  }
}

/** The keys of the messages that are active now. */
export function shown(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.active.map((message) => message.key);
}

/** The `nibpMeasured` actions the device sent. */
export function measuredActions(harness: Harness): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === "nibpMeasured");
}

/** The `nibpFailed` actions the device sent. */
export function failedActions(harness: Harness): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === "nibpFailed");
}

/** Tells the machine that the instructor armed (or, with `null`, cleared) the failure of the next measurement. */
export function armFailure(harness: Harness, kind: NibpFailureKind | null): void {
  send(harness, { type: "server.nibpFailNext", kind });
}

/** Takes the cuff off the patient. */
export function removeCuff(harness: Harness, overrides: PatientOverrides = {}): void {
  showPatient(harness, {
    ...overrides,
    attachments: { ...overrides.attachments, nibpCuff: false },
  });
}
