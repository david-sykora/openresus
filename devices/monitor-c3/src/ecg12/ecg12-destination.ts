import { ECG12_DESTINATION_ROWS } from "./ecg12-constants.js";
import { unchanged } from "./ecg12-preview.js";

import type { Ecg12State } from "./ecg12-model.js";
import type { Ecg12Input, Ecg12Step } from "./ecg12-step-types.js";

/**
 * The first visible row that keeps a row in view (C3-TX-004): the list scrolls only as far as it
 * must.
 *
 * @param row - The highlighted row.
 * @param top - The first visible row now.
 * @param count - The number of destinations.
 * @returns The first visible row, between 0 and the last position that fills the window.
 */
export function topFor(row: number, top: number, count: number): number {
  const lastTop = Math.max(0, count - ECG12_DESTINATION_ROWS);
  const scrolled = row < top ? row : Math.max(top, row - ECG12_DESTINATION_ROWS + 1);
  return Math.min(lastTop, Math.max(0, scrolled));
}

/** The row the dialog opens on: the default destination, else the first row (C3-TX-005, OQ-859). */
function initialRow(input: Ecg12Input): number {
  const index = input.destinations.findIndex((entry) => entry.name === input.defaultDestination);
  return Math.max(0, index);
}

/**
 * DG28, DG29: `Send` in the measured state. With a destination in the profile and no transmission
 * running the dialog opens; otherwise the failure text shows and nothing starts (C3-TX-002, C3-TX-012).
 *
 * @param state - The region `ecg12`, in `measured`.
 * @param input - The destinations, the default and whether a transmission runs.
 * @returns The new state and effects.
 */
export function pressSend(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  if (state.phase !== "measured") {
    return unchanged(state);
  }
  if (input.destinations.length === 0 || input.transmissionRunning) {
    return { state, effects: [{ kind: "sendFailure" }] };
  }
  const destRow = initialRow(input);
  return {
    state: {
      ...state,
      phase: "destination.select",
      destRow,
      destTop: topFor(destRow, 0, input.destinations.length),
    },
    effects: [],
  };
}

/**
 * DG30: a jog rotation moves the highlight by one row per detent, wrapping (C3-TX-006).
 *
 * @param state - The region `ecg12`, in `destination.select`.
 * @param delta - The detent: 1 clockwise, -1 counter-clockwise.
 * @param input - The destinations.
 * @returns The new state.
 */
export function rotateDestination(state: Ecg12State, delta: 1 | -1, input: Ecg12Input): Ecg12Step {
  const count = input.destinations.length;
  if (count === 0) {
    return unchanged(state);
  }
  const destRow = (((state.destRow + delta) % count) + count) % count;
  return {
    state: { ...state, destRow, destTop: topFor(destRow, state.destTop, count) },
    effects: [],
  };
}

/**
 * DG31: a jog press or `OK` confirms the highlighted row, closes the dialog and starts the
 * transmission (C3-TX-006, C3-TX-007).
 *
 * @param state - The region `ecg12`, in `destination.select`.
 * @param input - The destinations.
 * @returns The measured state and the `sendStart` effect.
 */
export function confirmDestination(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  const destination = input.destinations.at(state.destRow);
  if (destination === undefined) {
    return cancelDestination(state);
  }
  return {
    state: { ...state, phase: "measured", destRow: 0, destTop: 0 },
    effects: [{ kind: "sendStart", destination }],
  };
}

/**
 * DG32: `Cancel` or Back closes the dialog and sends nothing (C3-TX-006).
 *
 * @param state - The region `ecg12`, in `destination.select`.
 * @returns The measured state.
 */
export function cancelDestination(state: Ecg12State): Ecg12Step {
  return { state: { ...state, phase: "measured", destRow: 0, destTop: 0 }, effects: [] };
}
