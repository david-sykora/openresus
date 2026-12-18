import type { Rect } from "./layout-model.js";
import type { JSX } from "solid-js";

/** The origin of the stage: a region that is placed in stage coordinates. */
export const STAGE_ORIGIN: Rect = { x: 0, y: 0, width: 0, height: 0 };

/**
 * The style that puts an element at a region (UI-03). The position is relative to the top left
 * corner of `origin` (the region of the element's positioned parent), so a child lands at its
 * rectangle of the layout table whatever its parent is.
 *
 * @param region - The rectangle of the region in stage px.
 * @param origin - The region of the positioned parent; the stage by default.
 * @returns The `left`, `top`, `width` and `height` in px.
 */
export function placementOf(region: Rect, origin: Rect = STAGE_ORIGIN): JSX.CSSProperties {
  return {
    left: `${String(region.x - origin.x)}px`,
    top: `${String(region.y - origin.y)}px`,
    width: `${String(region.width)}px`,
    height: `${String(region.height)}px`,
  };
}

/**
 * The smallest rectangle that contains all of the given ones.
 *
 * @param first - A rectangle.
 * @param others - More rectangles.
 * @returns The bounding rectangle.
 */
export function boundsOf(first: Rect, ...others: readonly Rect[]): Rect {
  const all = [first, ...others];
  const x = Math.min(...all.map((region) => region.x));
  const y = Math.min(...all.map((region) => region.y));
  const right = Math.max(...all.map((region) => region.x + region.width));
  const bottom = Math.max(...all.map((region) => region.y + region.height));
  return { x, y, width: right - x, height: bottom - y };
}
