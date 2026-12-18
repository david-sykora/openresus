import { createSignalHistory, MIN_HISTORY_RETENTION_MS } from "@openresus/device-sdk/twelve-lead";
import type { MainsHz, SignalHistory } from "@openresus/device-sdk/twelve-lead";
import type { PatientSnapshot } from "@openresus/protocol";

import {
  CPR_RATE_CPM,
  MAINS_AMPLITUDE_MV,
  MOTION_INTENSITY,
} from "../screen/channels/channel-samplers.js";
import { historyInputsOf } from "./history-inputs.js";
import { unusableLeads } from "./lead-off.js";

import type { MachineFacts } from "./machine-facts.js";

/**
 * The signal history of a MonitorL15 and what feeds it: the patient snapshots the
 * device applies, and the pulses, the refractory period and the shocks of the machine.
 */
export interface DeviceHistory {
  /** The history now; it is another one after a power on brought another mains frequency. */
  readonly current: () => SignalHistory;
  /**
   * The session time from which the current history covers the signal, in milliseconds: when it began
   * to record (the first patient snapshot, or the power on that started it) or the
   * retention cut, whichever is later; `undefined` while it covers nothing. A window that starts
   * earlier cannot be frozen (`WINDOW_NOT_COVERED`).
   */
  readonly coveredFromMs: () => number | undefined;
  /**
   * Records a patient snapshot the device applies at a time: the inputs of the ECG, the lead-off
   * intervals of the twelve leads and the retention.
   */
  readonly applyPatient: (atMs: number, patient: PatientSnapshot) => void;
  /**
   * Records what the machine holds at a time: the refractory period, the pace pulses with the capture
   * each had when it was delivered, the shocks, and a change of the mains frequency.
   */
  readonly applyMachine: (atMs: number, facts: MachineFacts) => void;
}

function startHistory(mainsHz: MainsHz): SignalHistory {
  return createSignalHistory({
    retentionMs: MIN_HISTORY_RETENTION_MS,
    mainsHz,
    cprRateCpm: CPR_RATE_CPM,
    motionIntensity: MOTION_INTENSITY,
    mainsAmplitudeMv: MAINS_AMPLITUDE_MV,
  });
}

/** The latest pulse and shock the history has taken from the machine (each is recorded once). */
interface TakenFromMachine {
  pulseAtMs: number;
  shockAtMs: number;
}

/** Records the pulses and shocks of the machine that are new; tells whether there were any. */
function takeNew(history: SignalHistory, taken: TakenFromMachine, facts: MachineFacts): boolean {
  const pulses = facts.pulses.filter((pulse) => pulse.atMs > taken.pulseAtMs);
  const shocks = facts.shockTimesMs.filter((shockMs) => shockMs > taken.shockAtMs);
  pulses.forEach((pulse) => {
    history.addPacePulse({ atMs: pulse.atMs, captured: pulse.captured });
    taken.pulseAtMs = pulse.atMs;
  });
  shocks.forEach((shockMs) => {
    history.addShock(shockMs);
    taken.shockAtMs = shockMs;
  });
  return pulses.length > 0 || shocks.length > 0;
}

/**
 * Creates the history of a MonitorL15, empty until the first patient snapshot.
 *
 * @param mainsHz - The mains frequency of the setup profile at the start (`setup.general.lineFilterHz`).
 * @returns The history and its two inputs.
 */
export function createDeviceHistory(mainsHz: MainsHz): DeviceHistory {
  let history = startHistory(mainsHz);
  let hz = mainsHz;
  let patient: PatientSnapshot | undefined;
  let refractoryMs: number | undefined;
  let coveredFromMs: number | undefined;
  const taken: TakenFromMachine = {
    pulseAtMs: Number.NEGATIVE_INFINITY,
    shockAtMs: Number.NEGATIVE_INFINITY,
  };

  /** Drops what is older than the retention and moves the start of the coverage with it. */
  function prune(atMs: number): void {
    history.prune(atMs);
    coveredFromMs =
      coveredFromMs === undefined
        ? undefined
        : Math.max(coveredFromMs, atMs - MIN_HISTORY_RETENTION_MS);
  }

  function record(atMs: number, snapshot: PatientSnapshot): void {
    history.applyInputs(atMs, historyInputsOf(snapshot));
    coveredFromMs ??= atMs;
    history.setLeadsOff(atMs, unusableLeads(snapshot.attachments.ecgLeads));
    prune(atMs);
  }

  /** The history takes the mains frequency once: a new one starts from the state now. */
  function restart(atMs: number, nextHz: MainsHz): void {
    hz = nextHz;
    history = startHistory(nextHz);
    coveredFromMs = undefined;
    taken.pulseAtMs = Number.NEGATIVE_INFINITY;
    taken.shockAtMs = Number.NEGATIVE_INFINITY;
    if (refractoryMs !== undefined) {
      history.setRefractoryMs(atMs, refractoryMs);
    }
    if (patient !== undefined) {
      record(atMs, patient);
    }
  }

  return {
    current: () => history,
    coveredFromMs: () => coveredFromMs,
    applyPatient: (atMs, snapshot): void => {
      patient = snapshot;
      record(atMs, snapshot);
    },
    applyMachine: (atMs, facts): void => {
      if (facts.mainsHz !== hz) {
        restart(atMs, facts.mainsHz);
      }
      if (facts.refractoryMs !== refractoryMs) {
        refractoryMs = facts.refractoryMs;
        history.setRefractoryMs(atMs, refractoryMs);
      }
      if (takeNew(history, taken, facts)) {
        prune(atMs);
      }
    },
  };
}
