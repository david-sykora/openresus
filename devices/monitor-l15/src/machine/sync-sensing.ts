import { SENSE_MARKER_KEEP_MS, SYNC_BLINK_MS, SYNC_DELIVERY_WINDOW_MS } from "./constants.js";
import { signalOf } from "./monitoring-signals.js";

import type { MachineContext } from "./context.js";
import type { QrsDetectedEvent } from "./events.js";

/**
 * What the Sync mode needs to know about a sensed QRS complex (08-sync, S04, S09; OQ-330): the
 * pure questions on the context and on the event that the guards, the actions and the LED ask.
 */

/**
 * Whether channel 1 has an ECG source (OQ-330): a patient is known and the ECG signal is
 * `ok`. The 0.6 s lead-off pending state and every lost signal count as no source.
 *
 * @param context - The machine context.
 * @returns True when QRS complexes can be sensed on channel 1.
 */
export function ecgSourceOnChannel1(context: MachineContext): boolean {
  return context.patient !== undefined && signalOf(context).kind === "ok";
}

/**
 * The session time the sense triangle of a QRS complex stands at: the middle of the complex, where
 * the R peak is. The event carries the onset.
 *
 * @param qrs - The QRS complex.
 * @returns Session time in milliseconds.
 */
export function senseMarkerAtMs(qrs: QrsDetectedEvent): number {
  return qrs.at + Math.round(qrs.qrsMs / 2);
}

/**
 * The sense markers after one more is recorded; markers older than the last sweeps are dropped.
 *
 * @param markersMs - The recorded marker times, oldest first.
 * @param markerMs - The time of the new marker.
 * @param nowMs - Clock time in milliseconds.
 * @returns The marker times to keep.
 */
export function withSenseMarker(
  markersMs: readonly number[],
  markerMs: number,
  nowMs: number,
): readonly number[] {
  return [...markersMs.filter((time) => time >= nowMs - SENSE_MARKER_KEEP_MS), markerMs];
}

/**
 * Whether a sensed QRS can time a synchronised delivery (L15-SYN-006): it begins at or after
 * the SHOCK press and is reported at most 60 ms after its onset.
 *
 * @param qrs - The QRS complex.
 * @param pressedAtMs - Clock time when SHOCK was pressed; `undefined` when it was not.
 * @param nowMs - Clock time in milliseconds.
 * @returns True when the energy is delivered at this QRS.
 */
export function qrsTimesDelivery(
  qrs: QrsDetectedEvent,
  pressedAtMs: number | undefined,
  nowMs: number,
): boolean {
  return (
    pressedAtMs !== undefined && qrs.at >= pressedAtMs && nowMs - qrs.at <= SYNC_DELIVERY_WINDOW_MS
  );
}

/**
 * Whether the SYNC LED is lit at an instant (L15-SYN-003, OQ-001): steady while Sync is on, off
 * for 100 ms from each sensed QRS.
 *
 * @param syncOn - Sync mode is on.
 * @param sensedAtMs - Clock time of the last sensed QRS; `undefined` when none was.
 * @param nowMs - Clock time in milliseconds.
 * @returns True when the LED is lit.
 */
export function syncLedLit(
  syncOn: boolean,
  sensedAtMs: number | undefined,
  nowMs: number,
): boolean {
  const blinking =
    sensedAtMs !== undefined && nowMs >= sensedAtMs && nowMs < sensedAtMs + SYNC_BLINK_MS;
  return syncOn && !blinking;
}
