import { entryOf } from "../lookup.js";
import { heightOf } from "./layout.js";
import { TYPE_CLASSES } from "./typography.js";

import type { Box } from "./layout.js";
import type { TypeClass } from "./typography.js";

/**
 * The baseline of a single line whose capitals are centred vertically in a box (D3-SCR-069): the
 * middle of the box plus half the cap height of the type class.
 *
 * @param box - The box the text is centred in.
 * @param typeClass - The type class.
 * @returns The `y` of the baseline.
 */
export function centredBaselineOf(box: Box, typeClass: TypeClass): number {
  return box.top + heightOf(box) / 2 + entryOf(TYPE_CLASSES, typeClass).heightPx / 2;
}
