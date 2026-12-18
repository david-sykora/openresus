import type { MonitorD3Mode, MonitorD3SetupProfile } from "@openresus/protocol";

import type { ModePosition } from "./events.js";

/**
 * Whether the mode of a knob position asks for access before the device enters it: Manual Defib and
 * Pacer with `manual.therapyAccess` `confirmed` or `password` (D3-PWR-070). Monitor and AED mode never ask.
 *
 * @param position - The knob position.
 * @param profile - The profile in force.
 * @returns `true` when the device asks first.
 */
export function asksFor(position: ModePosition, profile: MonitorD3SetupProfile): boolean {
  return (
    (position === "manual" || position === "pacer") && profile.manual.therapyAccess !== "direct"
  );
}

/**
 * The mode the device actually runs after the knob went to a position (D3-PWR-070, D3-PWR-071): the
 * mode of the position, or Monitor mode when the access asks first; none for `off`.
 *
 * @param position - The knob position.
 * @param profile - The profile in force.
 * @returns The mode the device enters, or `undefined` for `off`.
 */
export function modeEnteredAt(
  position: ModePosition,
  profile: MonitorD3SetupProfile,
): MonitorD3Mode | undefined {
  if (position === "off") {
    return undefined;
  }
  return asksFor(position, profile) ? "monitor" : position;
}
