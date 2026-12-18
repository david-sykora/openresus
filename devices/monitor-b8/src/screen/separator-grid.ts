import { WAVEFORM_AREA_LEFT_WITH_PANEL, boxOf } from "./layout.js";

import type { ScreenBox } from "./layout.js";

/** The ID of a line of the separator grid: H1 to H4 horizontal, V1 to V4 vertical (B8-SCR-009). */
export type SeparatorId = "h1" | "h2" | "h3" | "h4" | "v1" | "v2" | "v3" | "v4";

/** One line of the grid: a rectangle of 2 px in `windowFrame`. */
export interface SeparatorSegment {
  readonly id: SeparatorId;
  readonly box: ScreenBox;
}

/**
 * The eight lines of the grid, both ends inclusive (B8-SCR-009, B8-SCR-046). There is no line at
 * the right edge of the column (x 1276..1277), none over the waveform area and none above the menu
 * bar (OQ-1367).
 */
const GRID: readonly SeparatorSegment[] = [
  { id: "h1", box: boxOf(960, 107, 1277, 108) },
  { id: "h2", box: boxOf(960, 320, 1277, 321) },
  { id: "h3", box: boxOf(960, 532, 1277, 533) },
  { id: "h4", box: boxOf(6, 745, 1277, 746) },
  { id: "v1", box: boxOf(960, 107, 961, 955) },
  { id: "v2", box: boxOf(324, 745, 325, 955) },
  { id: "v3", box: boxOf(642, 745, 643, 955) },
  { id: "v4", box: boxOf(6, 745, 7, 955) },
];

/** The lines that the empty slots 1 and 2 under a menu panel have: V2 and V4 (B8-SCR-052). */
const UNDER_PANEL: ReadonlySet<SeparatorId> = new Set<SeparatorId>(["v2", "v4"]);

/**
 * The lines of the separator grid. While a menu panel is open (it covers x 6..639) the lines V2
 * and V4 are not drawn and H4 starts at x 642, as the empty slots are not drawn then.
 *
 * @param panelOpen - A menu panel is open.
 * @returns The lines to draw, under the windows.
 */
export function separatorsOf(panelOpen: boolean): readonly SeparatorSegment[] {
  if (!panelOpen) {
    return GRID;
  }
  return GRID.filter((segment) => !UNDER_PANEL.has(segment.id)).map((segment): SeparatorSegment =>
    segment.id === "h4"
      ? { id: "h4", box: boxOf(WAVEFORM_AREA_LEFT_WITH_PANEL, 745, 1277, 746) }
      : segment,
  );
}
