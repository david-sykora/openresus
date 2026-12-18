import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";
import { createBeatSchedule } from "@openresus/waveforms";

import { factoryProfile } from "../setup-profile.js";
import { snapshotOf } from "./harness.test-support.js";
import { manualMachine, tap } from "./therapy-rig.test-support.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { SetupProfile } from "../setup-profile.js";
import type { ControlId } from "./events.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";
import type { PacerContext } from "./pacer-context.js";

/** The time the message `Self-test passed` of the boot stays, in milliseconds (L15-PWR-011). */
const SELF_TEST_MESSAGE_MS = 3000;

/** The `pacingChanged` action as the device sends it. */
export interface PacingChangedAction {
  readonly type: "pacingChanged";
  readonly on: boolean;
  readonly rateBpm: number;
  readonly currentMa: number;
  readonly mode: "demand" | "nonDemand";
  readonly paused: boolean;
  readonly at: number;
}

/**
 * A sinus rhythm with regular beats: no rate variability, the first QRS 160 ms after the start.
 *
 * @param rateBpm - The rate in beats per minute.
 * @param startedAtMs - Session time at which the rhythm starts.
 * @returns The rhythm of a patient snapshot.
 */
export function sinusAt(rateBpm: number, startedAtMs = 0): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "sinus",
    category: "perfusing",
    generator: {
      id: "sinus",
      params: { prMs: 160, qrsMs: 90, rateVariability: 0, morphology: "normal" },
    },
    rateBpm,
    amplitudeMv: 1,
    seed: 7,
    startedAtMs,
    shockAdvisory: { peakToPeakMv: 1.2, rateBpm, qrsMs: 90, pulseless: false },
  });
}

/**
 * The QRS onsets of a rhythm in a period, as the waveform engine schedules them.
 *
 * @param rhythm - The rhythm.
 * @param fromMs - Start of the period.
 * @param toMs - End of the period (exclusive).
 * @returns The onsets in ascending order.
 */
export function onsetsOf(rhythm: PatientRhythm, fromMs: number, toMs: number): readonly number[] {
  return createBeatSchedule(rhythm)
    .beatsBetween(fromMs, toMs)
    .filter((beat) => beat.qrsMs > 0)
    .map((beat) => beat.at);
}

/** The factory profile with other pacing values. */
export function pacingProfile(pacing: Partial<SetupProfile["pacing"]>): SetupProfile {
  return { ...factoryProfile, pacing: { ...factoryProfile.pacing, ...pacing } };
}

/**
 * A device in Manual mode with the pads on, a patient in asystole unless the test gives a rhythm,
 * and the message of the self-test gone.
 *
 * @param overrides - Fields of the patient to change.
 * @param options - Options of the harness.
 * @returns The running machine in `manual.idle` with the pacer off.
 */
export function pacerMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = manualMachine(overrides, options);
  harness.clock.advanceBy(SELF_TEST_MESSAGE_MS);
  return harness;
}

/** A device with the pacer on (dialog open on `Rate`). */
export function pacingNow(overrides: PatientOverrides = {}, options: HarnessOptions = {}): Harness {
  const harness = pacerMachine(overrides, options);
  tap(harness, "pacer");
  return harness;
}

/** Presses a control `times` times with `gapMs` between the presses. */
export function pressTimes(harness: Harness, control: ControlId, times: number, gapMs = 0): void {
  for (let index = 0; index < times; index += 1) {
    tap(harness, control);
    harness.clock.advanceBy(gapMs);
  }
}

/** The pacer context now. */
export function pacerOf(harness: Harness): PacerContext {
  return snapshotOf(harness).context.pacer;
}

/** Whether the pacer region is in `on.view.<view>`. */
export function inView(harness: Harness, view: "dialog" | "line" | "noElectrodes"): boolean {
  return snapshotOf(harness).matches({ on: { pacer: { on: { view } } } });
}

/** Whether the pacer region is on. */
export function pacerIsOn(harness: Harness): boolean {
  return snapshotOf(harness).matches({ on: { pacer: "on" } });
}

/** The session times of the pulses the pacer delivered, oldest first. */
export function pulseTimes(harness: Harness): readonly number[] {
  return pacerOf(harness).pulses.map((pulse) => pulse.atMs);
}

/** The `pacingChanged` actions the device sent, in order. */
export function pacingReports(harness: Harness): readonly PacingChangedAction[] {
  return harness.actions.flatMap((action) => (action.type === "pacingChanged" ? [action] : []));
}
