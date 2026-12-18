import type { ElectrodeId } from "@openresus/protocol";

import { monitoredMachine, showPatient } from "../monitoring/rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { MenuId } from "../menus/index.js";
import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";
import type { TwelveLeadContext } from "./twelve-lead-context.js";

/** The time the message `Self-test passed` of the boot stays, in milliseconds (L15-PWR-011). */
const SELF_TEST_MESSAGE_MS = 3000;

/** The patient of the tests: sinus rhythm, a 12-lead cable with every electrode on. */
export function withTwelveLeadCable(
  off: readonly ElectrodeId[] = [],
  overrides: PatientOverrides = {},
): PatientOverrides {
  return {
    ...overrides,
    attachments: { ...overrides.attachments, ecgLeads: { set: "twelveLead", off: [...off] } },
  };
}

/**
 * A device in Manual mode with a patient in sinus rhythm on a 12-lead cable with no electrode off,
 * and the message of the self-test gone.
 *
 * @param overrides - Fields of the patient to change (the cable is the 12-lead cable unless it says otherwise).
 * @param options - Options of the harness.
 * @returns The running machine, `acquisition` in `idle`.
 */
export function twelveLeadMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const patient =
    overrides.attachments?.ecgLeads === undefined ? withTwelveLeadCable([], overrides) : overrides;
  const harness = monitoredMachine(patient, options);
  harness.clock.advanceBy(SELF_TEST_MESSAGE_MS);
  return harness;
}

/** The states of the acquisition region the tests tell apart. */
export type AcquisitionState =
  "idle" | "sex" | "acquiring" | "noisy" | "analyzing" | "age.opening" | "age.open";

/** Whether the acquisition region is in a state. */
export function acquisitionIs(harness: Harness, state: AcquisitionState): boolean {
  const snapshot = snapshotOf(harness);
  if (state === "age.opening") {
    return snapshot.matches({ on: { acquisition: { age: "opening" } } });
  }
  if (state === "age.open") {
    return snapshot.matches({ on: { acquisition: { age: "open" } } });
  }
  return snapshot.matches({ on: { acquisition: state } });
}

/** The 12-lead context now. */
export function twelveLeadOf(harness: Harness): TwelveLeadContext {
  return snapshotOf(harness).context.twelveLead;
}

/** The keys of the 12-lead messages (SC-281 to SC-287). */
const TWELVE_LEAD_MESSAGE_KEYS: readonly string[] = [
  "acquiringTwelveLead",
  "analyzingTwelveLead",
  "noisyTwelveLead",
  "twelveLeadStopped",
  "twelveLeadUnavailable",
  "connectChestLeads",
  "excessiveNoiseTwelveLead",
];

/** The keys of the active 12-lead messages, oldest first; the lead-off and other messages are left out. */
export function twelveLeadMessages(harness: Harness): readonly string[] {
  return snapshotOf(harness)
    .context.messages.active.map((message) => message.key)
    .filter((key) => TWELVE_LEAD_MESSAGE_KEYS.includes(key));
}

/** The ID of the open menu; `undefined` when none is open. */
export function openMenuOf(harness: Harness): MenuId | undefined {
  return snapshotOf(harness).context.menu?.id;
}

/** Presses and releases 12-LEAD. */
export function pressTwelveLead(harness: Harness): void {
  tap(harness, "twelveLead");
}

/** Turns the speed dial `times` detents in a direction. */
export function turnDial(harness: Harness, delta: -1 | 1, times = 1): void {
  for (let index = 0; index < times; index += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
}

/** Presses the speed dial. */
export function pressDial(harness: Harness): void {
  send(harness, { type: "dial.press" });
}

/** Changes the patient: the electrodes that are off and other fields (the cable stays the 12-lead cable unless given). */
export function changePatient(harness: Harness, overrides: PatientOverrides): void {
  showPatient(
    harness,
    overrides.attachments?.ecgLeads === undefined ? withTwelveLeadCable([], overrides) : overrides,
  );
}

/** Puts electrodes of the 12-lead cable off (and keeps the others on). */
export function electrodesOff(harness: Harness, off: readonly ElectrodeId[]): void {
  showPatient(harness, withTwelveLeadCable(off));
}

/** Clears every cause of noise: all electrodes on, no motion, no electrical noise. */
export function patientQuiet(harness: Harness): void {
  showPatient(harness, withTwelveLeadCable([]));
}

/** The patient moves (motion artefact) on the 12-lead cable. */
export function patientMoves(harness: Harness, moves = true): void {
  showPatient(harness, withTwelveLeadCable([], { flags: { motion: moves } }));
}

/**
 * Presses 12-LEAD, lets the age prompt open, enters an age and `Female` with the speed dial and accepts
 * both: the acquisition runs.
 *
 * @param harness - The running machine.
 * @param ageYears - The age to enter; none leaves the cell on `---`.
 */
export function startAcquisition(harness: Harness, ageYears?: number): void {
  pressTwelveLead(harness);
  harness.clock.advanceBy(1000);
  if (ageYears !== undefined) {
    turnDial(harness, ageYears >= 50 ? 1 : -1, 1 + Math.abs(ageYears - 50));
  }
  pressDial(harness);
  turnDial(harness, 1);
  pressDial(harness);
}

/** Runs the whole 12-lead without noise: the acquisition, then the analysis, up to the end of it. */
export function completeTwelveLead(harness: Harness): void {
  harness.clock.advanceBy(11_000);
  harness.clock.advanceBy(1200);
}
