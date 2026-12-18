import { MIN_HISTORY_RETENTION_MS, createSignalHistory } from "@openresus/device-sdk/twelve-lead";
import type { SignalHistory } from "@openresus/device-sdk/twelve-lead";
import type { PatientSnapshot } from "@openresus/protocol";

import {
  CPR_RATE_CPM,
  MAINS_AMPLITUDE_MV,
  MAINS_HZ,
  MOTION_INTENSITY,
} from "../monitoring/artefacts.js";
import { historyInputsOf } from "./history-inputs.js";
import { unusableLeads } from "./lead-off.js";

/**
 * The signal history of a MonitorB8 and what feeds it (B8-L12-010): the patient snapshots the device
 * applies, whether it is on or off.
 */
export interface DeviceHistory {
  /** The history. It is one for the life of the instance: nothing restarts it. */
  readonly history: SignalHistory;
  /**
   * The session time from which the history covers the signal, in milliseconds: when it began to
   * record (the first patient snapshot) or the retention cut, whichever is later; `undefined`
   * while it covers nothing. A window that starts earlier cannot be frozen (`WINDOW_NOT_COVERED`).
   */
  readonly coveredFromMs: () => number | undefined;
  /** Counts the snapshots applied; the live traces read ahead and start again when it changes. */
  readonly revision: () => number;
  /**
   * Records a patient snapshot the device applies at a time: the inputs of the ECG, the lead-off
   * intervals of the twelve leads and the retention.
   */
  readonly applyPatient: (atMs: number, patient: PatientSnapshot) => void;
}

/**
 * Creates the history of a MonitorB8, empty until the first patient snapshot. The overlay values
 * are the ones the live ECG rows draw (B8-ECG-015, OQ-1437).
 *
 * @returns The history and its input.
 */
export function createDeviceHistory(): DeviceHistory {
  const history = createSignalHistory({
    retentionMs: MIN_HISTORY_RETENTION_MS,
    mainsHz: MAINS_HZ,
    cprRateCpm: CPR_RATE_CPM,
    motionIntensity: MOTION_INTENSITY,
    mainsAmplitudeMv: MAINS_AMPLITUDE_MV,
  });
  let coveredFromMs: number | undefined;
  let revision = 0;
  return {
    history,
    coveredFromMs: () => coveredFromMs,
    revision: () => revision,
    applyPatient: (atMs, patient): void => {
      revision += 1;
      history.applyInputs(atMs, historyInputsOf(patient));
      coveredFromMs ??= atMs;
      history.setLeadsOff(atMs, unusableLeads(patient.attachments.ecgLeads));
      history.prune(atMs);
      coveredFromMs = Math.max(coveredFromMs, atMs - MIN_HISTORY_RETENTION_MS);
    },
  };
}
