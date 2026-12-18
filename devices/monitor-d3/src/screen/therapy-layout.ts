import { THERAPY_PROMPT_SLOT_LEFT, THERAPY_PROMPT_SLOT_RIGHT } from "./window-layout.js";

/**
 * The positions and sizes inside the Manual Defib therapy window (07, 08, OQ-2445): the spec gives
 * them only as "about", so each one is a named constant. Offsets are from the top of the window;
 * the type classes of 02 decide the heights of the texts.
 */

/** The centre of `therapyPrompt` (x 200..589): the prompt lines, the energy number and the bar are centred on it. */
export const PROMPT_CENTRE_X = (THERAPY_PROMPT_SLOT_LEFT + THERAPY_PROMPT_SLOT_RIGHT + 1) / 2;

/** The inner margin of `therapyPrompt` on each side: a line is at most the slot minus both margins wide. */
export const PROMPT_MARGIN_PX = 6;

/** The widest a prompt line may be (px). */
export const PROMPT_LIMIT_PX =
  THERAPY_PROMPT_SLOT_RIGHT - THERAPY_PROMPT_SLOT_LEFT + 1 - 2 * PROMPT_MARGIN_PX;

/** Cap tops of the lines of the ready state: `Select Energy: (J)`, the energy number, the notice line (D3-MAN-012, D3-MAN-013). */
export const READY_PROMPT_TOP = 15;
export const READY_NUMBER_TOP = 59;
export const READY_NOTICE_TOP = 134;

/** Cap top of `Charging to <n> J` and the top and size of the charge bar (D3-MAN-027). */
export const CHARGING_PROMPT_TOP = 24;
export const CHARGE_BAR_TOP = 95;
export const CHARGE_BAR_WIDTH = 400;
export const CHARGE_BAR_HEIGHT = 25;

/** Cap tops of the two lines while charged (D3-MAN-034): the two-line pitch is 51 px. */
export const CHARGED_FIRST_TOP = 26;
export const CHARGED_SECOND_TOP = 77;

/** Cap top of a single centred message: `Charge Removed` (D3-MAN-041). */
export const SINGLE_MESSAGE_TOP = 26;

/** Cap tops of `Shock Delivered` and of the delivered energy under it (D3-MAN-044). */
export const DELIVERED_FIRST_TOP = 24;
export const DELIVERED_SECOND_TOP = 80;

/** Cap tops of the lines of `Impedance Too High, Shock Not Delivered` (D3-MAN-045). */
export const REFUSED_FIRST_TOP = 26;
export const REFUSED_PITCH = 51;

/** The pads tile below `Manual`: 130 x 68 px with corners of 5 px, a ring and a bolt in it (D3-MAN-034, D3-AED-013). */
export const PADS_TILE_LEFT = 25;
export const PADS_TILE_TOP = 64;
export const PADS_TILE_WIDTH = 130;
export const PADS_TILE_HEIGHT = 68;
export const PADS_TILE_RADIUS = 5;
/** The ring: an outer diameter of 58 px drawn with a 4 px stroke, so its centre line has the radius 27. */
export const PADS_RING_RADIUS = 27;
export const PADS_RING_STROKE = 4;
/** The bolt in the ring: a lightning bolt of 14 x 34 px, its corners as offsets from the centre of the ring. */
export const PADS_BOLT_WIDTH = 14;
export const PADS_BOLT_HEIGHT = 34;
export const PADS_BOLT_CORNERS: readonly (readonly [number, number])[] = [
  [3, -17],
  [-7, 2],
  [-1, 2],
  [-3, 17],
  [7, -4],
  [1, -4],
];

/** The impedance indicator: a rounded box of 180 x 40 px at the top of the right column (D3-MAN-050). */
export const IMPEDANCE_LEFT = 614;
export const IMPEDANCE_TOP = 6;
export const IMPEDANCE_WIDTH = 180;
export const IMPEDANCE_HEIGHT = 40;
export const IMPEDANCE_RADIUS = 5;

/** Its three circles of 34 px from the left edge of the first, and the right edge of the value (D3-MAN-050). */
export const IMPEDANCE_CIRCLE_DIAMETER = 34;
export const IMPEDANCE_CIRCLE_FIRST_X = 619;
export const IMPEDANCE_CIRCLE_PITCH = 38;
export const IMPEDANCE_VALUE_RIGHT_X = 780;
/** Cap top of the value from the top of the window: 11 px below the top of the box, which centres the 18 px capitals in it. */
export const IMPEDANCE_VALUE_TOP = 17;

/** The `SYNC` label below the indicator: 145 x 38 px, its text centred on the box (D3-SYN-004). */
export const SYNC_LEFT = 635;
export const SYNC_TOP = 51;
export const SYNC_WIDTH = 145;
export const SYNC_HEIGHT = 38;
export const SYNC_TEXT_TOP = 61;

/** `Energy:` and `Shocks:` with their values, labels from the left, values right-aligned (D3-MAN-011). */
export const INFO_LABEL_X = 616;
export const INFO_VALUE_RIGHT_X = 790;
export const ENERGY_VALUE_TOP = 100;
export const SHOCKS_VALUE_TOP = 134;
/** The label's cap top is this much below the value's, so both share one baseline. */
export const INFO_LABEL_DROP = 3;
