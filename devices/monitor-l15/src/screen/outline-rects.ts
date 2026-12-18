import type { LayoutRect } from "@openresus/device-sdk";

import { CHANNEL_AREAS, TILE, TILE_X, VITAL_COLUMN_WIDTH } from "./layout.js";
import { VITAL_AREA_HEIGHT } from "./vital-layout.js";

import type { OutlineArea } from "../machine/index.js";
import type { PlacedArea } from "./vital-areas.js";
import type { VitalAreaId } from "./vital-layout.js";

/** The outline of the speed dial on the home screen (L15-SCR-050, L15-SCR-054, L15-SCR-087). */

/** Where the outline stands and how it is drawn. */
export interface OutlineShape {
  readonly rect: LayoutRect;
  /** The outlined area is not drawn: the outline is dashed (L15-SCR-087, OQ-188). */
  readonly dashed: boolean;
}

const VITAL_TARGETS: ReadonlyMap<OutlineArea, VitalAreaId> = new Map<OutlineArea, VitalAreaId>([
  ["hr", "hr"],
  ["spo2", "spo2"],
  ["co2", "co2"],
  ["p1", "p1"],
  ["p2", "p2"],
  ["nibp", "nibp"],
]);

/** Fixed rectangles: the three channels and the wireless tile (L15-SCR-016 to L15-SCR-018, L15-SCR-070). */
const FIXED_OUTLINES: ReadonlyMap<OutlineArea, LayoutRect> = new Map<OutlineArea, LayoutRect>([
  ["channel1", CHANNEL_AREAS.channel1],
  ["channel2", CHANNEL_AREAS.channel2],
  ["channel3", CHANNEL_AREAS.channel3],
  ["wireless", { x: TILE_X.wireless, y: TILE.y, width: TILE.width, height: TILE.height }],
]);

function referenceRect(id: VitalAreaId, order: readonly VitalAreaId[]): LayoutRect {
  let top = 0;
  for (const other of order) {
    if (other === id) {
      break;
    }
    top += new Map(Object.entries(VITAL_AREA_HEIGHT)).get(other) ?? 0;
  }
  return {
    x: 0,
    y: top,
    width: VITAL_COLUMN_WIDTH,
    height: new Map(Object.entries(VITAL_AREA_HEIGHT)).get(id) ?? 0,
  };
}

const REFERENCE_ORDER: readonly VitalAreaId[] = ["hr", "spo2", "co2", "p1", "p2", "nibp"];

function vitalOutline(id: VitalAreaId, placed: readonly PlacedArea[]): OutlineShape {
  const found = placed.find(
    (entry) => entry.area.id === id || (id === "p2" && entry.area.id === "temp"),
  );
  if (found !== undefined) {
    return {
      rect: { x: 0, y: found.top, width: VITAL_COLUMN_WIDTH, height: found.height },
      dashed: false,
    };
  }
  return { rect: referenceRect(id, REFERENCE_ORDER), dashed: true };
}

/**
 * The rectangle of an outline target.
 *
 * @param area - The outlined area.
 * @param placed - The visible vital areas and their places.
 * @returns The rectangle and whether it is dashed; `undefined` for `time` and `battery`, whose
 * edges the specification does not give (OQ-244), so nothing is drawn for them.
 */
export function outlineShape(
  area: OutlineArea,
  placed: readonly PlacedArea[],
): OutlineShape | undefined {
  const fixed = FIXED_OUTLINES.get(area);
  if (fixed !== undefined) {
    return { rect: fixed, dashed: false };
  }
  const id = VITAL_TARGETS.get(area);
  return id === undefined ? undefined : vitalOutline(id, placed);
}
