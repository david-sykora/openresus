import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient, patientWith } from "../monitoring/fixtures.test-support.js";
import {
  effectsOfType,
  powerOn,
  profileWith,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";

import type { MonitoringState } from "../monitoring/channel-state.js";
import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

export { monitoredPatient, patientWith, profileWith };

/**
 * A device with the hooks of the monitoring channels, switched on in monitoring mode.
 *
 * @param patient - The patient snapshot given before the switch-on, or none.
 * @param options - More options of the harness.
 * @returns The running machine.
 */
export function monitoringRig(patient?: PatientOverrides, options: HarnessOptions = {}): Harness {
  const harness = startMachine({ hooks: DEVICE_AREA_HOOKS, ...options });
  if (patient !== undefined) {
    sendPatient(harness, monitoredPatient(patient));
  }
  powerOn(harness);
  return harness;
}

/** The monitoring part of the context. */
export function monitoringOf(harness: Harness): MonitoringState {
  return snapshotOf(harness).context.monitoring;
}

/** The keys of the technical texts the status/alarm line has, newest last. */
export function technicalKeys(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.technical.map((entry) => entry.key);
}

/** The server gives the device a QRS at the time now. */
export function qrsNow(harness: Harness): void {
  send(harness, { type: "patient.qrs", at: harness.clock.now() });
}

/** A QRS every `intervalMs`, `count` times, the clock moving by the interval before each. */
export function qrsEvery(harness: Harness, intervalMs: number, count: number): void {
  for (let beat = 0; beat < count; beat += 1) {
    harness.clock.advanceBy(intervalMs);
    qrsNow(harness);
  }
}

/** The gain of the QRS/pulse tones the machine asked for so far. */
export function toneGains(harness: Harness): readonly number[] {
  return effectsOfType(harness, "playTone")
    .filter((effect) => effect.id === "tone-qrs")
    .map((effect) => effect.gain);
}
