import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { monitorViewOf } from "./monitor-view.js";
import { observe, startMonitoring } from "./monitoring-state.js";

import type { MonitorView } from "./monitor-view.js";
import type { MonitoringState } from "./monitoring-state.js";

/** The factory settings with a change of some groups. */
export function settingsWith(changes: Partial<MonitorB8SetupProfile> = {}): MonitorB8SetupProfile {
  return { ...monitorB8FactoryProfile, ...changes };
}

/**
 * The channels after a switch-on at time 0 and a look every `stepMs` up to `untilMs`, the patient
 * of each time given by `patientAt`.
 *
 * @param patientAt - The patient at a time.
 * @param untilMs - The last time.
 * @param settings - The settings in force.
 * @param stepMs - The time between two looks; one second.
 * @returns The channels.
 */
export function monitoringAt(
  patientAt: PatientSnapshot | ((atMs: number) => PatientSnapshot),
  untilMs: number,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  stepMs = 1000,
): MonitoringState {
  const at = (ms: number): PatientSnapshot =>
    typeof patientAt === "function" ? patientAt(ms) : patientAt;
  let state = startMonitoring(at(0), settings, 0);
  for (let ms = stepMs; ms <= untilMs; ms += stepMs) {
    state = observe(state, at(ms), settings, ms);
  }
  return state;
}

/** The view of channels that looked at a patient. */
export function viewOf(
  state: MonitoringState,
  patient: PatientSnapshot,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
): MonitorView {
  return monitorViewOf({ state, settings, patient });
}
