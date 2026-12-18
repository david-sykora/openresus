import type { PixelRect } from "./geometry.js";

/**
 * The geometry of the therapy panel in the 640 x 480 grid (C3-AED-011 to C3-AED-021, C3-MAN-005
 * to C3-MAN-014): `x`, `y`, `width`, `height` of every box, and the caps of the texts as the
 * first row of their capitals.
 */

/** The title lines, bold, at x 11: `Defibrillator` from y 284 and `Manual` from y 312 (C3-AED-012, C3-MAN-006). */
export const TITLE_X = 11;
export const TITLE_LINE_1_TOP = 284;
export const TITLE_LINE_2_TOP = 312;

/** The outlined label `Auto Analyse` after `AED` on the second title line, x 80..189, y 310..328 (C3-AED-012). */
export const AUTO_ANALYSE_BOX: PixelRect = { x: 80, y: 310, width: 110, height: 19 };

/** The metronome line under the title: small bold text from x 11, capitals from y 344 (C3-AED-013, C3-MAN-007). */
export const METRONOME_LINE_X = 11;
export const METRONOME_LINE_TOP = 344;

/** The analysis progress bar in place of the sync boxes, x 14..196, y 366..388 (C3-AED-019). */
export const PROGRESS_BAR: PixelRect = { x: 14, y: 366, width: 183, height: 23 };

/** The sync boxes `ASYNC` (x 13..82) and `SYNC` (x 88..157), y 368..384 (C3-MAN-008). */
export const SYNC_BOX_ASYNC: PixelRect = { x: 13, y: 368, width: 70, height: 17 };
export const SYNC_BOX_SYNC: PixelRect = { x: 88, y: 368, width: 70, height: 17 };

/** The caption `Auto Sync.` centred under both boxes, capitals from y 392 (C3-MAN-008). */
export const SYNC_CAPTION_CENTRE_X = 85;
export const SYNC_CAPTION_TOP = 392;

/** The energy box, x 212..400, y 275..358 (C3-AED-014). */
export const ENERGY_BOX: PixelRect = { x: 212, y: 275, width: 189, height: 84 };

/** The right edges of the energy digits and of the `J` inside the box (C3-AED-014). */
export const ENERGY_DIGITS_RIGHT_X = 372;
export const ENERGY_UNIT_RIGHT_X = 392;

/** The impedance boxes `LOW` (x 211..266), `OK` (x 277..334) and `HIGH` (x 343..400), y 366..384 (C3-AED-015). */
export const IMPEDANCE_BOX_LOW: PixelRect = { x: 211, y: 366, width: 56, height: 19 };
export const IMPEDANCE_BOX_OK: PixelRect = { x: 277, y: 366, width: 58, height: 19 };
export const IMPEDANCE_BOX_HIGH: PixelRect = { x: 343, y: 366, width: 58, height: 19 };

/** The caption `Impedance` centred at x 306, capitals from y 391 (C3-AED-015). */
export const IMPEDANCE_CAPTION_CENTRE_X = 306;
export const IMPEDANCE_CAPTION_TOP = 391;

/** The charge bar, x 412..424, y 275..385 (C3-AED-016). */
export const CHARGE_BAR: PixelRect = { x: 412, y: 275, width: 13, height: 111 };

/** The pie chart: centre (485, 330), radius 55 (C3-AED-017). */
export const PIE_CENTRE = { x: 485, y: 330 } as const;
export const PIE_RADIUS = 55;

/** The counter column, right-aligned at x 627; the rows start at y 284, 326 and 368 (C3-AED-018). */
export const COUNTER_RIGHT_X = 627;
export const COUNTER_ROW_TOPS: readonly [number, number, number] = [284, 326, 368];

/** The symbol after a counter is a square of this side; the digits end this far left of it (C3-MAN-013, OQ-773). */
export const COUNTER_SYMBOL_SIDE = 12;
export const COUNTER_SYMBOL_GAP = 4;

/** The separator between the upper panel part and the instruction line, x 6..634 at y 406 (C3-AED-020). */
export const PANEL_SEPARATOR: PixelRect = { x: 6, y: 406, width: 629, height: 1 };
