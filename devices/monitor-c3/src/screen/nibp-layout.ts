import { SCREEN_WIDTH } from "./geometry.js";

import type { PixelRect } from "./geometry.js";

/**
 * The layout of the NIBP user interface in the 640 x 480 grid (C3-NBP-001, C3-NBP-002, C3-NBP-003):
 * the positions of the large view and of the trend view.
 */

/** The area the user interface covers: x 0..639, y 264..455, over curve fields 3 and 4 (C3-NBP-001). */
export const NIBP_AREA: PixelRect = { x: 0, y: 264, width: SCREEN_WIDTH, height: 192 };

/** The pressure scale: outline x 110..150, y 279..399, 0.4 px per mmHg, 0 mmHg at the bottom (C3-NBP-002). */
export const NIBP_SCALE: PixelRect = { x: 110, y: 279, width: 40, height: 120 };

/** The scale is 0.4 px per mmHg (C3-NBP-002). */
export const NIBP_PX_PER_MMHG = 0.4;

/** The labelled ticks of the scale (C3-NBP-002). */
export const NIBP_SCALE_TICKS_MMHG: readonly number[] = [300, 200, 100, 0];

/**
 * The y of a pressure on the scale.
 *
 * @param mmHg - The pressure.
 * @returns The row in screen px; 0 mmHg is the bottom of the outline.
 */
export function scaleY(mmHg: number): number {
  return NIBP_SCALE.y + NIBP_SCALE.height - mmHg * NIBP_PX_PER_MMHG;
}

/** The labels of the scale stand at x 152..176 (C3-NBP-002). */
export const NIBP_SCALE_LABEL_X = 152;

/** The arrow `➜` stands at x 87..105 at the height of the selected initial pressure (C3-NBP-002). */
export const NIBP_POINTER: PixelRect = { x: 87, y: 0, width: 18, height: 12 };

/** The left part: `NIBP` x 14, capitals y 280..297; `mmHg` x 14, y 322..343 (C3-NBP-002). */
export const NIBP_TITLE = { x: 14, baseline: 297 } as const;
export const NIBP_UNIT = { x: 14, baseline: 338 } as const;

/** The framed R-wave indicator x 20..69, y 366..390 (C3-NBP-002, C3-NBP-024). */
export const NIBP_INDICATOR: PixelRect = { x: 20, y: 366, width: 49, height: 24 };

/** The result `<sys> / <dia>` is centred in x 229..509 with digits y 282..335 (C3-NBP-002). */
export const NIBP_RESULT = { centreX: 369, baseline: 335 } as const;

/** `(<MAP>)` x 354..399, y 349..369 and the stars x 400..495 (C3-NBP-002). */
export const NIBP_MAP = { x: 354, baseline: 366 } as const;
export const NIBP_STARS = { x: 400, y: 346, size: 26, pitch: 34.5 } as const;

/** `Last:` x 476, the time x 543, capitals y 385..398 (C3-NBP-002). */
export const NIBP_LAST = { labelX: 476, timeX: 543, baseline: 398 } as const;

/** The bottom row y 432..445 (C3-NBP-002): its texts stand above the softkeys they belong to. */
export const NIBP_BOTTOM_BASELINE = 445;

/** The first row of the trend view: `123 / 83` x 244..346, y 283..301 (C3-NBP-003). */
export const NIBP_TREND_FIRST = {
  x: 244,
  baseline: 301,
  mapX: 372,
  starsX: 432,
  timeX: 530,
} as const;

/** The four smaller rows have a pitch of 17 px from y 318 (C3-NBP-003). */
export const NIBP_TREND_ROW = {
  firstBaseline: 329,
  pitch: 17,
  mapX: 372,
  starsX: 432,
  timeX: 530,
} as const;

/** The separator line between the first and the smaller rows (C3-NBP-003). */
export const NIBP_TREND_SEPARATOR: PixelRect = { x: 244, y: 309, width: 348, height: 1 };

/** The stars of the trend view: 14 px in the first row, 10 px in the smaller rows (OQ-759). */
export const NIBP_TREND_STARS = { first: 14, row: 10 } as const;
