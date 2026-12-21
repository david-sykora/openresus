import { createSignalHistory, MIN_HISTORY_RETENTION_MS } from "@openresus/device-sdk/twelve-lead";
import type { SignalHistory } from "@openresus/device-sdk/twelve-lead";
import type { PatientSnapshot } from "@openresus/protocol";

import {
  CPR_RATE_CPM,
  MAINS_AMPLITUDE_MV,
  MAINS_HZ,
  MOTION_INTENSITY,
} from "../screen/curve-samplers.js";
import { historyInputsOf } from "./history-inputs.js";
import { unusableLeads } from "./lead-off.js";

import type { MachineFacts } from "./machine-facts.js";

/**
 * The signal history of a MonitorC3 and what feeds it (C3-L12-018, C3-L12-019): the patient
 * snapshots the device applies, whether it is on or off, the pulses and the refractory period
 * of the pacer, and the shocks the device delivered (C3-ECG-036).
 */
export interface DeviceHistory {
  /** The history. It is one for the life of the instance: the mains frequency is not simulated, so nothing restarts it. */
  readonly history: SignalHistory;
  /**
   * The session time from which the history covers the signal, in milliseconds: when it began to
   * record (the first patient snapshot) or the retention cut, whichever is later; `undefined`
   * while it covers nothing. A window that starts earlier cannot be frozen (`WINDOW_NOT_COVERED`).
   */
  readonly coveredFromMs: () => number | undefined;
  /**
   * Records a patient snapshot the device applies at a time: the inputs of the ECG, the lead-off
   * intervals of the twelve leads and the retention.
   */
  readonly applyPatient: (atMs: number, patient: PatientSnapshot) => void;
  /**
   * Records what the machine holds at a time: the refractory period, the pace pulses with the
   * capture each had when it was delivered and the shocks; each pulse and each shock once, when it
   * is first seen.
   */
  readonly applyMachine: (atMs: number, facts: MachineFacts) => void;
}

/**
 * Creates the history of a MonitorC3, empty until the first patient snapshot.
 *
 * @returns The history and its two inputs.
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
  let refractoryMs: number | undefined;
  let lastPulseAtMs = Number.NEGATIVE_INFINITY;
  let lastShockAtMs = Number.NEGATIVE_INFINITY;

  /** Drops what is older than the retention and moves the start of the coverage with it. */
  function prune(atMs: number): void {
    history.prune(atMs);
    coveredFromMs =
      coveredFromMs === undefined
        ? undefined
        : Math.max(coveredFromMs, atMs - MIN_HISTORY_RETENTION_MS);
  }

  return {
    history,
    coveredFromMs: () => coveredFromMs,
    applyPatient: (atMs, patient): void => {
      history.applyInputs(atMs, historyInputsOf(patient));
      coveredFromMs ??= atMs;
      history.setLeadsOff(atMs, unusableLeads(patient.attachments));
      prune(atMs);
    },
    applyMachine: (atMs, facts): void => {
      if (facts.refractoryMs !== undefined && facts.refractoryMs !== refractoryMs) {
        refractoryMs = facts.refractoryMs;
        history.setRefractoryMs(atMs, refractoryMs);
      }
      const fresh = facts.pulses.filter((pulse) => pulse.atMs > lastPulseAtMs);
      for (const pulse of fresh) {
        history.addPacePulse({ atMs: pulse.atMs, captured: pulse.captured });
        lastPulseAtMs = pulse.atMs;
      }
      const freshShocks = facts.shockTimesMs.filter((shockMs) => shockMs > lastShockAtMs);
      for (const shockMs of freshShocks) {
        history.addShock(shockMs);
        lastShockAtMs = shockMs;
      }
      if (fresh.length > 0 || freshShocks.length > 0) {
        prune(atMs);
      }
    },
  };
}
