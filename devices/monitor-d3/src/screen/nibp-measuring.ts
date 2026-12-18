import { digitsWidthOf } from "./nibp-metrics.js";
import { NO_NIBP_PARTS, nibpText } from "./nibp-part-types.js";

import type { Box } from "./layout.js";
import type { NibpLabels, NibpPartsView } from "./nibp-part-types.js";

/**
 * `nibpBlock` while a measurement runs (D3-NBP-003, D3-SCR-125, OQ-2436): the previous pair is
 * `valueS` in `nibpDim` with its digits at y 355..381 (block top + 25 to + 51; measured 354..380, 1 px lower so that the descender of a Cyrillic `у` of the mode text stays clear of it), `Cuff` and the live
 * pressure stand at the right in place of the mean. The pressure is `valueL` right-aligned at block
 * right - 20 with its baseline at block bottom + 1 - 9 (y 416), `Cuff` is `blockLabel` right-aligned
 * 6 px left of the pressure with its baseline at block bottom + 1 - 14 (y 411).
 */
export const NIBP_PREVIOUS_BASELINE_OFFSET = 51;
export const NIBP_CUFF_RIGHT_INSET = 20;
export const NIBP_CUFF_VALUE_BASELINE_FROM_BOTTOM = 9;
export const NIBP_CUFF_LABEL_BASELINE_FROM_BOTTOM = 14;
export const NIBP_CUFF_GAP_PX = 6;

/**
 * `Cuff` and the live pressure in place of the mean (D3-NBP-003, D3-SCR-125).
 *
 * @param box - The block.
 * @param cuffMmHg - The live cuff pressure in mmHg.
 * @param labels - The texts in the screen language.
 * @returns The two texts.
 */
export function cuffPartsOf(box: Box, cuffMmHg: number, labels: NibpLabels): NibpPartsView {
  const value = String(cuffMmHg);
  const right = box.right - NIBP_CUFF_RIGHT_INSET;
  const valueLeft = right - digitsWidthOf(value.length, "valueL");
  return {
    ...NO_NIBP_PARTS,
    texts: [
      nibpText(
        "nibp-cuff-value",
        value,
        right,
        box.bottom + 1 - NIBP_CUFF_VALUE_BASELINE_FROM_BOTTOM,
        "valueL",
        "end",
      ),
      nibpText(
        "nibp-cuff-label",
        labels.cuff,
        valueLeft - NIBP_CUFF_GAP_PX,
        box.bottom + 1 - NIBP_CUFF_LABEL_BASELINE_FROM_BOTTOM,
        "blockLabel",
        "end",
      ),
    ],
  };
}
