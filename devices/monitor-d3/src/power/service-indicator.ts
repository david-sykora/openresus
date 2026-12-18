import { SERVICE_FLASH_HALF_MS } from "./timeline.js";

import type { BatteryContent } from "./battery.js";

/**
 * Whether `ledService` flashes (D3-PWR-062, D3-SET-035): no battery present, mains on and
 * `alarms.noBatteryStatusIndicator` on, in every power state.
 *
 * @param battery - What the battery slot holds.
 * @param mains - Whether mains is on.
 * @param settingOn - `alarms.noBatteryStatusIndicator` of the profile in force.
 * @returns `true` while the cross flashes.
 */
export function serviceFlashes(
  battery: BatteryContent,
  mains: boolean,
  settingOn: boolean,
): boolean {
  return battery === "absent" && mains && settingOn;
}

/**
 * Whether the red cross of `ledService` is in its red phase: 0.5 s red from the moment the
 * condition began, 0.5 s unlit, and so on (D3-PWR-062; the start of the red phase:
 * OQ-2402).
 *
 * @param flashFromMs - The session time at which the flashing condition began.
 * @param nowMs - The session time.
 * @returns `true` in a red phase.
 */
export function serviceCrossLit(flashFromMs: number, nowMs: number): boolean {
  const phase = Math.floor((nowMs - flashFromMs) / SERVICE_FLASH_HALF_MS);
  return phase % 2 === 0;
}

/**
 * The session time of the next change of the flashing phase after `nowMs`.
 *
 * @param flashFromMs - The session time at which the flashing condition began.
 * @param nowMs - The session time.
 * @returns The time of the next edge, after `nowMs`.
 */
export function nextServiceEdge(flashFromMs: number, nowMs: number): number {
  const phase = Math.floor((nowMs - flashFromMs) / SERVICE_FLASH_HALF_MS);
  return flashFromMs + (phase + 1) * SERVICE_FLASH_HALF_MS;
}
