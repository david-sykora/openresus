import { PACER_MAX_LATE_MS, PACER_PAUSE_DIVISOR } from "./constants.js";

/**
 * The timing of the pacer as pure functions: the pulses sit on a grid that is computed
 * from the pacing epoch (`round(epoch + n * interval)`), never accumulated from timeouts. The
 * machine keeps the epoch, the index of the next slot and the time of the last event.
 */

/** Where the pulse grid starts and which slot comes next. */
export interface PacerSlots {
  /** The epoch in milliseconds of the clock. */
  readonly epochMs: number;
  /** The index of the next slot; slot `n` is at `round(epochMs + n * escapeIntervalMs)`. */
  readonly slotIndex: number;
}

const MS_PER_MINUTE = 60_000;

/**
 * The rate the pacer paces at (L15-PAC-018, OQ-169).
 *
 * @param rateBpm - The set rate in pulses per minute.
 * @param paused - PAUSE is held.
 * @returns The set rate, or a quarter of it during PAUSE (without rounding).
 */
export function effectiveRateBpm(rateBpm: number, paused: boolean): number {
  return paused ? rateBpm / PACER_PAUSE_DIVISOR : rateBpm;
}

/**
 * The escape interval of the pacer (L15-PAC-004): 60 s divided by the effective rate.
 *
 * @param rateBpm - The set rate in pulses per minute.
 * @param paused - PAUSE is held.
 * @returns The interval in milliseconds, not rounded.
 */
export function escapeIntervalMs(rateBpm: number, paused: boolean): number {
  return MS_PER_MINUTE / effectiveRateBpm(rateBpm, paused);
}

/**
 * The clock time of a slot of the grid.
 *
 * @param slots - The epoch and the index.
 * @param intervalMs - The escape interval in milliseconds.
 * @returns The time rounded to whole milliseconds, computed from the epoch.
 */
export function slotTimeMs(slots: PacerSlots, intervalMs: number): number {
  return Math.round(slots.epochMs + slots.slotIndex * intervalMs);
}

/**
 * The grid of a pacer that has just been turned on: the epoch is the time it was turned on and
 * the first slot is one escape interval later.
 *
 * @param nowMs - Clock time in milliseconds.
 * @returns The slots.
 */
export function slotsAtStart(nowMs: number): PacerSlots {
  return { epochMs: nowMs, slotIndex: 1 };
}

/**
 * The grid after a sensed beat moved the epoch to its onset: the next slot is one escape interval later.
 *
 * @param beatMs - The onset of the beat in milliseconds.
 * @returns The slots.
 */
export function slotsAfterBeat(beatMs: number): PacerSlots {
  return { epochMs: beatMs, slotIndex: 1 };
}

/**
 * The grid after a pulse (or a slot at 0 mA) was served: the next slot of the same grid.
 *
 * @param slots - The slots now.
 * @returns The slots with the index one higher.
 */
export function slotsAfterSlot(slots: PacerSlots): PacerSlots {
  return { epochMs: slots.epochMs, slotIndex: slots.slotIndex + 1 };
}

/**
 * The time of the slot that was served last, on the grid it belongs to (the previous index).
 *
 * @param slots - The slots now.
 * @param intervalMs - The escape interval of that grid in milliseconds.
 * @returns The time in milliseconds.
 */
export function lastSlotMs(slots: PacerSlots, intervalMs: number): number {
  return Math.round(slots.epochMs + (slots.slotIndex - 1) * intervalMs);
}

/**
 * The grid after a RATE change, a PAUSE press or a PAUSE release: the next slot is the
 * last slot plus the new escape interval, or now if that is already past, and the epoch moves there.
 *
 * @param lastSlotAtMs - The time of the last slot in milliseconds.
 * @param newIntervalMs - The new escape interval in milliseconds.
 * @param nowMs - Clock time in milliseconds.
 * @returns The slots.
 */
export function slotsAfterIntervalChange(
  lastSlotAtMs: number,
  newIntervalMs: number,
  nowMs: number,
): PacerSlots {
  const candidateMs = Math.round(lastSlotAtMs + newIntervalMs);
  return candidateMs >= nowMs
    ? { epochMs: lastSlotAtMs, slotIndex: 1 }
    : { epochMs: nowMs, slotIndex: 0 };
}

/**
 * Skips the slots that are too late to deliver (a device that stood still does not burst): the
 * first slot that is at most {@link PACER_MAX_LATE_MS} late, or the next one after it.
 *
 * @param slots - The slots now.
 * @param intervalMs - The escape interval in milliseconds.
 * @param nowMs - Clock time in milliseconds.
 * @returns The slots with the index moved on; the same slots when the next slot is not too late.
 */
export function skipLateSlots(slots: PacerSlots, intervalMs: number, nowMs: number): PacerSlots {
  if (slotTimeMs(slots, intervalMs) >= nowMs - PACER_MAX_LATE_MS) {
    return slots;
  }
  const firstLive = Math.ceil((nowMs - PACER_MAX_LATE_MS - slots.epochMs) / intervalMs);
  return { epochMs: slots.epochMs, slotIndex: Math.max(slots.slotIndex, firstLive) };
}

/**
 * Steps a value by a signed amount and keeps it inside its range (RATE, CURRENT, the speed dial).
 *
 * @param value - The value now.
 * @param delta - The signed amount to add.
 * @param min - The lowest value.
 * @param max - The highest value.
 * @returns The new value, clamped.
 */
export function steppedWithin(value: number, delta: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value + delta));
}
