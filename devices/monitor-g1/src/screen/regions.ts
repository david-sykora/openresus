import { placementOf } from "./placement.js";

import type { Rect, RegionName, StageLayout } from "./layout-model.js";
import type { JSX } from "solid-js";

/** The attributes that put an element at a region of the layout (UI-03). */
export interface RegionAttributes {
  /** The name of the region; tests and the journeys read the rectangle of the element by it. */
  readonly "data-region": RegionName;
  /** The position and size in px, relative to the parent region. */
  readonly style: JSX.CSSProperties;
}

/**
 * The rectangle of a region of the layout.
 *
 * @param layout - The layout of the stage in force.
 * @param name - The region.
 * @returns Its rectangle in stage px.
 */
export function regionOf(layout: StageLayout, name: RegionName): Rect {
  const { [name]: region } = layout.regions;
  return region;
}

/**
 * The attributes of an element that stands at a region of the layout of the stage in force. The
 * rectangle comes from the layout tables and from nothing else (UI-03, G1-STG-010).
 *
 * @param layout - The layout of the stage in force.
 * @param name - The region of the element.
 * @param parent - The region (or the rectangle) of the positioned parent element; the stage when there is none.
 * @returns The attributes to spread on the element.
 */
export function regionAttributes(
  layout: StageLayout,
  name: RegionName,
  parent?: RegionName | Rect,
): RegionAttributes {
  const origin = typeof parent === "string" ? regionOf(layout, parent) : parent;
  return { "data-region": name, style: placementOf(regionOf(layout, name), origin) };
}

/**
 * Joins class names; an absent name is skipped.
 *
 * @param names - The class names.
 * @returns One `class` value.
 */
export function classes(...names: readonly (string | undefined)[]): string {
  return names.filter((name) => name !== undefined).join(" ");
}
