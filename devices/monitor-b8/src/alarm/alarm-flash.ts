import { blinkPhase } from "@openresus/device-sdk/alarms";

import type { FixedPriority } from "./alarm-catalogue.js";

/** The flash of a priority: the time in the on phase and in the off phase in milliseconds. */
interface Flash {
  readonly onMs: number;
  readonly offMs: number;
}

/** High priority: period 500 ms, box and light on for 250 ms (B8-ALM-091, OQ-1233). */
export const HIGH_FLASH: Flash = { onMs: 250, offMs: 250 };

/** Medium priority: period 1600 ms, box and light on for 800 ms (B8-ALM-091, B8-ALM-101). */
export const MEDIUM_FLASH: Flash = { onMs: 800, offMs: 800 };

/** The flash of a priority; `undefined` for low priority, which is steady (B8-ALM-090, B8-ALM-100). */
function flashOf(priority: FixedPriority): Flash | undefined {
  switch (priority) {
    case "high":
      return HIGH_FLASH;
    case "medium":
      return MEDIUM_FLASH;
    case "low":
      return undefined;
  }
}

/**
 * Whether the box or the light of a priority is in its on phase (B8-ALM-091, B8-ALM-101): the phase
 * starts with the on phase at `startedAtMs`, the time at which the deciding alarm became active
 * (OQ-1469); a low alarm is steady.
 *
 * @param priority - The priority.
 * @param startedAtMs - When the deciding alarm became active.
 * @param nowMs - The time of the clock.
 * @returns `true` in the on phase and for a low alarm.
 */
export function flashIsOn(priority: FixedPriority, startedAtMs: number, nowMs: number): boolean {
  const flash = flashOf(priority);
  return flash === undefined || blinkPhase(flash.onMs, flash.offMs, startedAtMs, nowMs);
}

/**
 * The next time the flash of a priority changes its phase: the on and the off phase last the same
 * time for both flashing priorities.
 *
 * @param priority - The priority.
 * @param startedAtMs - When the deciding alarm became active.
 * @param nowMs - The time of the clock.
 * @returns A time after `nowMs`, or `undefined` for a steady alarm.
 */
export function nextFlashEdgeMs(
  priority: FixedPriority,
  startedAtMs: number,
  nowMs: number,
): number | undefined {
  const flash = flashOf(priority);
  if (flash === undefined) {
    return undefined;
  }
  if (nowMs < startedAtMs) {
    return startedAtMs;
  }
  return startedAtMs + (Math.floor((nowMs - startedAtMs) / flash.onMs) + 1) * flash.onMs;
}
