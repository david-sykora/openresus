import type { DeviceInstanceId, PacerPauseKind } from "@openresus/protocol";

import type {
  PacingMode,
  PacingRow,
  PacingRowKind,
  PacingRowsOptions,
} from "./device-state-types.js";
import type { TimelineItem } from "./timeline-types.js";

/** How long a change must stand without a further change before the pacer counts as set (L15-PAC-025). */
export const PACING_SET_DELAY_MS = 10_000;

/** The values of one `pacingChanged` entry that the rows depend on. */
interface PacingState {
  readonly on: boolean;
  readonly rateBpm: number;
  readonly currentMa: number;
  readonly mode: PacingMode;
  readonly paused: boolean;
  /** Whether OVERDRIVE is selected; `false` when the entry says nothing. */
  readonly overdrive: boolean;
  /** What the pause does; `quarterRate` when the entry says nothing and while not paused. */
  readonly pauseKind: PacerPauseKind;
}

/** A `pacingChanged` item of one device with its payload. */
interface PacingStep {
  readonly timeMs: number;
  readonly seq: number;
  readonly state: PacingState;
}

/** The pacer before the first entry of a device: off, and a current of 0. */
const PACER_OFF: PacingState = {
  on: false,
  rateBpm: 0,
  currentMa: 0,
  mode: "demand",
  paused: false,
  overdrive: false,
  pauseKind: "quarterRate",
};

function byTimeThenSeq(left: PacingStep, right: PacingStep): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

function byRowTimeThenSeq(left: PacingRow, right: PacingRow): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.sourceSeq - right.sourceSeq : byTime;
}

function valuesDiffer(before: PacingState, after: PacingState): boolean {
  return (
    before.rateBpm !== after.rateBpm ||
    before.currentMa !== after.currentMa ||
    before.mode !== after.mode ||
    before.paused !== after.paused ||
    before.overdrive !== after.overdrive ||
    before.pauseKind !== after.pauseKind
  );
}

/**
 * Which row an entry gives, from the state before it and the state it states, or `null` when it
 * gives none. While the pacer is off the current counts as 0, so a pacer turned on with a current
 * above 0 has started.
 */
function classify(before: PacingState, after: PacingState): PacingRowKind | null {
  if (!before.on) {
    return after.on && after.currentMa > 0 ? "started" : null;
  }
  if (!after.on) {
    return "stopped";
  }
  if (after.paused && !before.paused) {
    return "paused";
  }
  if (before.currentMa === 0 && after.currentMa > 0) {
    return "started";
  }
  return valuesDiffer(before, after) ? "changed" : null;
}

function rowOf(
  kind: PacingRowKind,
  deviceInstanceId: DeviceInstanceId | null,
  step: PacingStep,
): PacingRow {
  return {
    kind,
    deviceInstanceId,
    timeMs: step.timeMs,
    sourceSeq: step.seq,
    rateBpm: step.state.rateBpm,
    currentMa: step.state.currentMa,
    mode: step.state.mode,
    ...(step.state.overdrive ? { overdrive: true as const } : {}),
    ...(step.state.pauseKind === "stopped" ? { pauseKind: "stopped" as const } : {}),
  };
}

function setRowOf(change: PacingRow): PacingRow {
  return { ...change, kind: "set", timeMs: change.timeMs + PACING_SET_DELAY_MS };
}

/** The rows of one device, from its steps in the order of the timeline. */
function rowsOfDevice(
  deviceInstanceId: DeviceInstanceId | null,
  steps: readonly PacingStep[],
  untilMs: number | undefined,
): readonly PacingRow[] {
  const rows: PacingRow[] = [];
  let before = PACER_OFF;
  let lastChange: PacingRow | null = null;
  for (const step of steps) {
    const kind = classify(before, step.state);
    before = step.state;
    if (kind === null) {
      continue;
    }
    const row = rowOf(kind, deviceInstanceId, step);
    if (lastChange !== null && row.timeMs - lastChange.timeMs >= PACING_SET_DELAY_MS) {
      rows.push(setRowOf(lastChange));
    }
    lastChange = kind === "started" || kind === "changed" ? row : null;
    rows.push(row);
  }
  if (
    lastChange !== null &&
    untilMs !== undefined &&
    untilMs >= lastChange.timeMs + PACING_SET_DELAY_MS
  ) {
    rows.push(setRowOf(lastChange));
  }
  return rows;
}

/** The `pacingChanged` items grouped by device, each group sorted by time then `seq`. */
function stepsByDevice(
  items: readonly TimelineItem[],
): ReadonlyMap<DeviceInstanceId | null, readonly PacingStep[]> {
  const groups = new Map<DeviceInstanceId | null, PacingStep[]>();
  for (const item of items) {
    if (item.entry.type !== "pacingChanged") {
      continue;
    }
    const { on, rateBpm, currentMa, mode, paused } = item.entry.payload;
    const { overdrive, pauseKind } = item.entry.payload;
    const deviceInstanceId = item.source.kind === "device" ? item.source.deviceInstanceId : null;
    const steps = groups.get(deviceInstanceId) ?? [];
    steps.push({
      timeMs: item.timeMs,
      seq: item.seq,
      state: {
        on,
        rateBpm,
        currentMa,
        mode,
        paused,
        overdrive: overdrive ?? false,
        // A pause kind only means something while paused.
        pauseKind: paused ? (pauseKind ?? "quarterRate") : "quarterRate",
      },
    });
    groups.set(deviceInstanceId, steps);
  }
  return groups;
}

/**
 * Derives the pacing events (L15-PAC-025) from the `pacingChanged` entries of each device. A pure
 * function of its arguments that reads no clock; the times are the effective times of the items,
 * not the `at` of the payload.
 *
 * - `started`: the current goes from 0 to above 0 while the pacer is on (a pacer turned on with a
 *   current above 0 counts, a pacer turned on at 0 mA gives no row).
 * - `changed`: rate, current or mode changed while on, the current went back to 0 while on, or
 *   PAUSE was released.
 * - `paused`: `paused` became true while on. `stopped`: `on` became false.
 * - An entry that changes none of on, rate, current, mode and paused gives no row and does not
 *   restart the window of `set`.
 * - `set` follows only `started` and `changed`, 10 000 ms after that row. A further row of the
 *   same device less than 10 000 ms later suppresses it; at exactly 10 000 ms the `set` row comes
 *   first. After the last row it is given only when `untilMs` is at least 10 000 ms later.
 *
 * @param items - The timeline, from `foldTimeline`, in any order.
 * @param options - `untilMs`, the session time the record is read up to.
 * @returns The rows of all devices ordered by time, then by `sourceSeq`.
 */
export function pacingRows(
  items: readonly TimelineItem[],
  options: PacingRowsOptions = {},
): readonly PacingRow[] {
  const rows: PacingRow[] = [];
  for (const [deviceInstanceId, steps] of stepsByDevice(items)) {
    rows.push(...rowsOfDevice(deviceInstanceId, [...steps].sort(byTimeThenSeq), options.untilMs));
  }
  return rows.sort(byRowTimeThenSeq);
}
