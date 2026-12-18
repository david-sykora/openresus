import type { DialRotateEvent } from "../machine/events.js";
import type { ControlId, MachineEvent } from "../machine/index.js";

/**
 * The event of a control going down (L15-CTL-060).
 *
 * @param id - The control.
 * @returns `press.<id>`.
 */
export function pressEvent(id: ControlId): MachineEvent {
  return { type: `press.${id}` };
}

/**
 * The event of a control coming up (L15-CTL-060).
 *
 * @param id - The control.
 * @returns `release.<id>`.
 */
export function releaseEvent(id: ControlId): MachineEvent {
  return { type: `release.${id}` };
}

/**
 * The events of a turn of the speed dial: one event of one detent each, so a
 * turn of several detents is several events (L15-CTL-050).
 *
 * @param delta - Detents turned; positive is clockwise.
 * @returns One `dial.rotate` event per detent; none for 0.
 */
export function rotateEvents(delta: number): readonly DialRotateEvent[] {
  const direction = delta > 0 ? 1 : -1;
  const detents = Math.abs(Math.round(delta));
  return Array.from({ length: detents }, (): DialRotateEvent => ({
    type: "dial.rotate",
    delta: direction,
  }));
}
