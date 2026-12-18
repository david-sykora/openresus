import { patientInRhythm } from "../therapy/rhythms.test-support.js";
import {
  ADVISORY_PROFILE,
  AED_PROFILE,
  aedMachine,
  aedMachineInRhythm,
} from "./aed-rig.test-support.js";
import { powerOn, send, snapshotOf, startMachine } from "./harness.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";
import type { ManualDialog } from "./therapy-context.js";

/** The `aed` group of the setup profile. */
type AedSetup = SetupProfile["aed"];

/** The `manual` group of the setup profile. */
type ManualSetup = SetupProfile["manual"];

/** The setup of the AED start with changed options of the AED protocol and of the Manual access. */
export function aedOptions(
  aed: Partial<AedSetup>,
  manual: Partial<ManualSetup> = {},
): SetupProfile {
  return {
    ...AED_PROFILE,
    aed: { ...AED_PROFILE.aed, ...aed },
    manual: { ...AED_PROFILE.manual, ...manual },
  };
}

/** A device in AED mode with a patient in a rhythm and changed options. */
export function aedMachineWith(
  rhythm: string,
  aed: Partial<AedSetup>,
  manual: Partial<ManualSetup> = {},
  options: HarnessOptions = {},
): Harness {
  return aedMachineInRhythm(rhythm, { ...options, setup: aedOptions(aed, manual) });
}

/** A device with changed options that is powered on while the pads are off the patient. */
export function aedMachineWithPadsOff(rhythm: string, aed: Partial<AedSetup>): Harness {
  const harness = startMachine({ setup: aedOptions(aed) });
  const patient = patientInRhythm(rhythm);
  send(harness, {
    type: "patient.updated",
    snapshot: { ...patient, attachments: { ...patient.attachments, pads: false } },
  });
  powerOn(harness);
  return harness;
}

/** A device with changed options that is powered on while the therapy cable is faulty. */
export function aedMachineWithFaultyCableAnd(aed: Partial<AedSetup>): Harness {
  const harness = startMachine({ setup: aedOptions(aed) });
  send(harness, { type: "server.cableFault" });
  send(harness, { type: "patient.updated", snapshot: patientInRhythm("vf") });
  powerOn(harness);
  return harness;
}

/** A device in advisory monitoring with changed options of the AED protocol and of the Manual access. */
export function advisoryMachineWith(
  aed: Partial<AedSetup>,
  manual: Partial<ManualSetup> = {},
): Harness {
  return aedMachine(
    {},
    {
      setup: {
        ...ADVISORY_PROFILE,
        aed: { ...ADVISORY_PROFILE.aed, ...aed },
        manual: { ...ADVISORY_PROFILE.manual, ...manual },
      },
    },
  );
}

/** The dialog of the Manual access that is open, if one is. */
export function dialogOf(harness: Harness): ManualDialog | undefined {
  return snapshotOf(harness).context.therapy.dialog;
}

/** Turns the speed dial by one detent. */
export function rotateDial(harness: Harness, delta: -1 | 1): void {
  send(harness, { type: "dial.rotate", delta });
}

/** Presses the speed dial. */
export function pressDial(harness: Harness): void {
  send(harness, { type: "dial.press" });
}

/** The reason of the CPR interval that runs: the initial, pre-shock or a normal one. */
export function cprReasonOf(harness: Harness): string | undefined {
  return snapshotOf(harness).context.therapy.cprReason;
}

/** The tones without the tocks of the metronome. */
export function tonesOf(harness: Harness): readonly string[] {
  return harness.tones.filter((tone) => tone !== "tone-metronome-tock");
}

/** The seconds to the end of the countdown of the interval that runs. */
export function secondsLeft(harness: Harness): number {
  const end = snapshotOf(harness).context.therapy.cprEndAtMs;
  return end === undefined ? Number.NaN : (end - harness.clock.now()) / 1000;
}

/**
 * Runs the clock to the end of the countdown, which is rounded to the end of a compression cycle
 * (L15-AED-023) and known after the first tick of the countdown.
 *
 * @param harness - The running machine, in a countdown of more than a second.
 * @param beforeMs - Stop this many milliseconds before the end.
 */
export function advanceToEnd(harness: Harness, beforeMs = 0): void {
  harness.clock.advanceBy(1000);
  const end = snapshotOf(harness).context.therapy.cprEndAtMs;
  if (end === undefined) {
    throw new Error("no CPR interval");
  }
  harness.clock.advanceBy(end - harness.clock.now() - beforeMs);
}
