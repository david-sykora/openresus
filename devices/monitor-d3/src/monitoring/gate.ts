/**
 * The history of a signal that is on or off, for the pleth row and the capnogram row (D3-SPO-005,
 * D3-SPO-006, D3-CO2-002, D3-CO2-003): the sweep asks, for every time it writes, whether the row had
 * its signal then, so a change applies from the sweep position and the trace goes on from there, as
 * the ECG rows do (D3-ECG-027, `ecg-trace.ts`).
 */

/** What a row draws from a time on. */
export interface GateEntry {
  /** The session time from which the entry holds. */
  readonly atMs: number;
  /** The row shows its signal (`true`) or the flat line (`false`). */
  readonly on: boolean;
}

/** The history of one row, oldest first. */
export type Gate = readonly GateEntry[];

/** The history is kept this long: more than the longest sweep (513 px at 6.25 mm/s are 15.6 s). */
export const GATE_KEPT_MS = 30_000;

/** A row that never had its signal. */
export const GATE_OFF: Gate = [];

/**
 * Whether the row shows its signal at a time: the entry in force then; a time before the history
 * begins, and a row without history, show nothing.
 *
 * @param gate - The history of the row.
 * @param atMs - The session time.
 * @returns `true` while the row shows its signal.
 */
export function gateOnAt(gate: Gate, atMs: number): boolean {
  return gate.findLast((entry) => entry.atMs <= atMs)?.on ?? false;
}

/**
 * Appends what the row shows from now on; nothing is added while it is the same as before. Entries
 * older than the longest sweep are dropped except the one still in force at the cut.
 *
 * @param gate - The history of the row.
 * @param on - The row shows its signal from now on.
 * @param nowMs - The session time.
 * @returns The new history; the same one when nothing changes.
 */
export function withGate(gate: Gate, on: boolean, nowMs: number): Gate {
  const last = gate.at(-1);
  if (last === undefined ? !on : last.on === on) {
    return gate;
  }
  const cut = nowMs - GATE_KEPT_MS;
  const firstKept = Math.max(
    0,
    gate.findLastIndex((entry) => entry.atMs <= cut),
  );
  return [...gate.slice(firstKept), { atMs: nowMs, on }];
}
