import type { StageOrientation } from "@openresus/device-sdk/stage";

import { LANDSCAPE_LAYOUT } from "./layout-landscape.js";
import { PORTRAIT_LAYOUT } from "./layout-portrait.js";

import type { StageLayout } from "./layout-model.js";

export type { Rect, RegionName, StageLayout } from "./layout-model.js";
export { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT };

/**
 * The fixed layout of the stage in force (G1-STG-010, UI-03). Components take every coordinate
 * from it and never from a literal of their own.
 *
 * @param orientation - The orientation `FixedStage` reports.
 * @returns The layout tables of that stage.
 */
export function layoutOf(orientation: StageOrientation): StageLayout {
  return orientation === "portrait" ? PORTRAIT_LAYOUT : LANDSCAPE_LAYOUT;
}
