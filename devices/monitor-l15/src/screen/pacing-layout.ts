import type { LayoutRect } from "@openresus/device-sdk";

import { PANEL } from "./panel-layout.js";
import { textWidthPx } from "./typography.js";

/**
 * Geometry of the pacing dialog (L15-SCR-129, L15-PAC-026; SC-050 to SC-052). The dialog is its own
 * panel: x 164..632, y 157..425 on the 640 x 480 grid, with the header bar y 157..187. Coordinates
 * inside it are panel-local (origin at its top left corner). Measures the specification gives are
 * quoted; the others are derived and marked so.
 */

/** The dialog: x 164..632, y 157..425 (L15-PAC-026). It ends 4 px under the top of message row 1; the message area is on top there. */
export const PACING_PANEL: LayoutRect = { x: 164, y: 157, width: 468, height: 268 };

/** The measures of the frame, the header and the rules under it (the header bar is y 157..187, L15-PAC-026; frame and rules as `PANEL`, derived). */
export const PACING_HEADER = {
  /** The header bar from the top of the dialog to the rules, frame included. */
  height: 30,
  /** Baseline of the 19 px caps centred in the bar (derived). */
  baseline: 25,
  /** The mode field starts at x about 176 (local 12), the rate field is centred at x about 400 (local 236), the current field ends at x about 625 (local 461). */
  modeX: 12,
  rateX: 236,
  currentX: 461,
} as const;

/** The first row of the body under the rules: y local 33 (the 30 px header, then the 2 px dark and the 1 px light rule, derived from `PANEL`). */
export const PACING_BODY_TOP = PACING_HEADER.height + PANEL.titleRuleDark + PANEL.titleRuleLight;

/** The label `Rate` or `Current`: centred, y 238..255, so its baseline is local 98 (L15-PAC-026). */
export const PACING_LABEL = { x: PACING_PANEL.width / 2, baseline: 255 - PACING_PANEL.y } as const;

/** The white value box: x 281..522, y 260..322 (L15-PAC-026). */
export const PACING_VALUE_BOX: LayoutRect = {
  x: 281 - PACING_PANEL.x,
  y: 260 - PACING_PANEL.y,
  width: 522 - 281,
  height: 322 - 260,
};

/**
 * The blue box inside the value box: as wide as its text, inset 3 px from the top and the bottom
 * as the highlight of the energy dialog (L15-PAC-026, L15-SCR-128). The value is 44 px bold white
 * with digits of 31 px, centred in the box (as the energy value, OQ-282).
 */
export const PACING_VALUE = {
  inset: 3,
  baseline: Math.round((PACING_VALUE_BOX.height + 31) / 2),
} as const;

/**
 * The rectangle of the blue box for a value text, centred in the value box.
 *
 * @param text - The value with its unit, for example `60 PPM`.
 * @returns The box in panel-local px.
 */
export function valueHighlightOf(text: string): LayoutRect {
  const width = Math.min(PACING_VALUE_BOX.width, Math.ceil(textWidthPx("energyValue", text)));
  return {
    x: PACING_VALUE_BOX.x + Math.round((PACING_VALUE_BOX.width - width) / 2),
    y: PACING_VALUE_BOX.y + PACING_VALUE.inset,
    width,
    height: PACING_VALUE_BOX.height - 2 * PACING_VALUE.inset,
  };
}

/**
 * The three fields of the pacer line in the message row (L15-PAC-028, SC-053): the mode at x about
 * 176, the rate centred at x about 400 and the current ending at x about 625, the places of the
 * fields of the dialog header on the screen.
 */
export const PACER_LINE_FIELDS = {
  modeX: PACING_PANEL.x + PACING_HEADER.modeX,
  rateX: PACING_PANEL.x + PACING_HEADER.rateX,
  currentX: PACING_PANEL.x + PACING_HEADER.currentX,
} as const;
