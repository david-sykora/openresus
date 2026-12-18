import type { SignalHistory, TwelveLeadRecord } from "@openresus/device-sdk/twelve-lead";

/** What a window is frozen from: the signal history and the time from which it covers the signal. */
export interface HistorySource {
  /** The signal history of the device; one for the life of the instance. */
  readonly history: SignalHistory;
  /** The session time from which the history covers the signal, in ms; `undefined` while it covers nothing. */
  readonly coveredFromMs: () => number | undefined;
  /** Counts the patient snapshots the history has applied; a read of the future is stale once it changes. */
  readonly revision: () => number;
}

/**
 * What the traces of the 12-lead view are drawn from (B8-L12-010, B8-L12-017): the signal history of
 * the device with the time from which it covers the signal, and the records of the device page, one
 * of which the report state shows.
 */
export interface TwelveLeadSources extends HistorySource {
  /** The records of the device, oldest first. */
  readonly records: () => readonly TwelveLeadRecord[];
}
