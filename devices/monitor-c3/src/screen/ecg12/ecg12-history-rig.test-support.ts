import type { SignalHistory, TwelveLeadSignal } from "@openresus/device-sdk/twelve-lead";

import { monitoredPatient } from "../../monitoring/fixtures.test-support.js";
import { createDeviceHistory } from "../../twelve-lead/index.js";

import type { PatientOverrides } from "../../monitoring/fixtures.test-support.js";
import type { DeviceHistory } from "../../twelve-lead/index.js";
import type { PreviewHistory } from "./ecg12-source.js";

/** The patient of the history tests: sinus rhythm at 60 /min on the 6-pole cable. */
export const TWELVE_LEAD_PATIENT: PatientOverrides = {
  attachments: { ecgLeads: { set: "twelveLead", off: [] } },
};

/**
 * A device history that has seen a patient from a time on.
 *
 * @param atMs - The session time of the first snapshot.
 * @param patient - What the patient looks like.
 * @returns The history.
 */
export function historyOf(
  atMs = 0,
  patient: PatientOverrides = TWELVE_LEAD_PATIENT,
): DeviceHistory {
  const history = createDeviceHistory();
  history.applyPatient(atMs, monitoredPatient(patient));
  return history;
}

/** What the preview source reads from a device history. */
export function previewOf(history: DeviceHistory): PreviewHistory {
  return { history: () => history.history, coveredFromMs: history.coveredFromMs };
}

/** A history that counts how often it is frozen and from which times: the observer of the sharing of one re-sample. */
export interface CountingHistory extends PreviewHistory {
  readonly freezes: number[];
}

/**
 * Wraps a signal history so that every `freeze` is noted in a list; everything else goes to the
 * real history.
 *
 * @param real - The real history.
 * @param freezes - Where the times of the `freeze` calls are noted.
 * @returns The history to read through.
 */
export function observedHistory(real: SignalHistory, freezes: number[]): SignalHistory {
  return {
    applyInputs: (atMs, inputs): void => {
      real.applyInputs(atMs, inputs);
    },
    addPacePulse: (pulse): void => {
      real.addPacePulse(pulse);
    },
    setRefractoryMs: (atMs, ms): void => {
      real.setRefractoryMs(atMs, ms);
    },
    addShock: (atMs): void => {
      real.addShock(atMs);
    },
    setLeadsOff: (atMs, leads): void => {
      real.setLeadsOff(atMs, leads);
    },
    prune: (nowMs): void => {
      real.prune(nowMs);
    },
    freeze: (windowStartMs): TwelveLeadSignal => {
      freezes.push(windowStartMs);
      return real.freeze(windowStartMs);
    },
  };
}

/**
 * The inputs of a preview source over an observed history of a device.
 *
 * @param device - The device history.
 * @returns The inputs and the list of the freeze times.
 */
export function countingPreview(device: DeviceHistory): CountingHistory {
  const freezes: number[] = [];
  const counted = observedHistory(device.history, freezes);
  return { history: () => counted, coveredFromMs: device.coveredFromMs, freezes };
}
