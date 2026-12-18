import type { MenuId } from "../menus/index.js";
import type { OutlineArea } from "./context.js";

/** The areas of the home screen in the order the speed dial moves the outline (L15-SCR-050). */
export const OUTLINE_ORDER: readonly OutlineArea[] = [
  "channel1",
  "channel2",
  "channel3",
  "hr",
  "spo2",
  "co2",
  "p1",
  "p2",
  "nibp",
  "time",
  "battery",
  "wireless",
];

/**
 * Moves the outline by detents of the speed dial (UI01, UI02).
 *
 * @param current - The outlined area; `undefined` when there is no outline.
 * @param delta - Detents; positive is clockwise.
 * @returns With no outline the first detent in either direction outlines channel 1;
 * otherwise the area `delta` places on, stopping at the first and last area (OQ-188).
 */
export function moveOutline(current: OutlineArea | undefined, delta: number): OutlineArea {
  const first = OUTLINE_ORDER.at(0) ?? "channel1";
  if (current === undefined) {
    return first;
  }
  const last = OUTLINE_ORDER.length - 1;
  const index = Math.min(last, Math.max(0, OUTLINE_ORDER.indexOf(current) + delta));
  return OUTLINE_ORDER.at(index) ?? first;
}

/**
 * The menu a press opens, by area; areas without an entry open none. The pressure, temperature
 * and wireless menus are not in 1.0 (docs/ideas.md): P1, P2 and the wireless tile open the
 * `Not Implemented` panel (UI03, UI04).
 */
const AREA_MENUS: ReadonlyMap<OutlineArea, MenuId> = new Map<OutlineArea, MenuId>([
  ["channel2", "channel"],
  ["channel3", "channel"],
  ["p1", "notImplemented"],
  ["p2", "notImplemented"],
  ["hr", "hr"],
  ["spo2", "spo2"],
  ["co2", "co2"],
  ["nibp", "nibp"],
  ["wireless", "notImplemented"],
]);

/**
 * Names the menu a press on an area opens (UI03, UI04).
 *
 * @param area - The outlined area.
 * @returns The menu; `notImplemented` for `p1`, `p2` and `wireless`; `undefined` for
 * `channel1`, `time` and `battery` (no menu is described, UI05).
 */
export function menuForArea(area: OutlineArea): MenuId | undefined {
  return AREA_MENUS.get(area);
}
