import type { LayoutRect } from "@openresus/device-sdk";

import { MESSAGE_ROWS } from "./layout.js";
import { MENU_PANEL } from "./panel-layout.js";
import { TEXT_STYLES } from "./typography.js";

/**
 * Geometry of the therapy panels (L15-SCR-128, 07-manual-therapy "Panels").
 * The panel is the menu panel (477 x 269 px at x 163, y 155); coordinates are
 * panel-local, as in `panel-layout.ts`. The specification gives the charge bar
 * (x 67..359, 26 px high), the shock counter (about 35 px wide, screen x 600..635)
 * and the text at y about 139; everything else is derived from the nearest panel,
 * the confirmation dialog (L15-SCR-127), and marked "derived".
 */

/**
 * The therapy panel: the menu panel up to the top of message row 1 (screen y 421), so that no message
 * row overlaps it and the message area stays visible (L15-MAN-019, L15-SCR-020, OQ-282).
 */
export const THERAPY_PANEL: LayoutRect = {
  x: MENU_PANEL.x,
  y: MENU_PANEL.y,
  width: MENU_PANEL.width,
  height: MESSAGE_ROWS.upper.y - MENU_PANEL.y,
};

/** The body top and the body bottom inside the frame of the therapy panel (derived from `PANEL`). */
export const THERAPY_BODY = { top: 37, bottom: 264, left: 2, right: 475 } as const;

/** The height of the body of the therapy panel in px. */
const BODY_HEIGHT = THERAPY_BODY.bottom - THERAPY_BODY.top;

/**
 * The y of a share of the body height, panel-local.
 *
 * @param share - A share of the body height, 0 at the body top.
 * @returns The y in px.
 */
export function bodyY(share: number): number {
  return THERAPY_BODY.top + share * BODY_HEIGHT;
}

/**
 * The baseline of a line of `panelLine` text centred (by its cap height) on a share of the body height.
 *
 * @param share - The share of the body height the line is centred on.
 * @returns The baseline in px, rounded.
 */
export function lineBaselineAt(share: number): number {
  return Math.round(bodyY(share) + TEXT_STYLES.panelLine.heightPx / 2);
}

/**
 * The positions in the panels as shares of the body height: the centres of the text lines and the tops
 * and bottoms of the boxes (OQ-282).
 */
export const BODY_SHARES = {
  /** The prompt line of the energy dialog and of the connect panels. */
  prompt: 0.24,
  /** The first and the second line of the charged panel, and its shock box and bottom line. */
  charged: { first: 0.12, second: 0.25, boxTop: 0.31, boxBottom: 0.82, bottom: 0.92 },
  /** The line, the bar and the bottom line of the charging panel. */
  charging: { line: 0.25, barTop: 0.31, barBottom: 0.42, bottom: 0.94 },
  /** `Energy delivered`; the single lines of the AED panels sit there too (derived). */
  delivered: 0.45,
  /** The centres of `Start CPR` and of the large timer digits of the CPR panels. */
  cpr: { label: 0.25, timer: 0.48 },
  /** Top of the energy value box and the white picture field top and bottom. */
  energyBoxTop: 0.3,
  fieldTop: 0.31,
  fieldBottom: 0.83,
} as const;

/** Baselines of the centred `panelLine` text lines, from the shares, and their 30 px pitch. */
export const THERAPY_LINES = {
  pitch: 30,
  /** The prompt line of the energy dialog and the connect panels. */
  prompt: lineBaselineAt(BODY_SHARES.prompt),
  /** The two lines of the charged panel start here. */
  upper: lineBaselineAt(BODY_SHARES.charged.first),
  /** The line of the charging panel. */
  charging: lineBaselineAt(BODY_SHARES.charging.line),
  /** `Energy delivered`. */
  single: lineBaselineAt(BODY_SHARES.delivered),
  /** The bottom line `To cancel, push Speed Dial` of the charged and of the charging panel. */
  bottom: lineBaselineAt(BODY_SHARES.charged.bottom),
  bottomCharging: lineBaselineAt(BODY_SHARES.charging.bottom),
  /** The large timer of the CPR panels, its digits centred on 0.48 of the body height. */
  timer: Math.round(bodyY(BODY_SHARES.cpr.timer) + TEXT_STYLES.panelTimer.heightPx / 2),
  /** `Start CPR` of the CPR panels, centred on 0.25 of the body height. */
  cprLabel: lineBaselineAt(BODY_SHARES.cpr.label),
  /** The two lines of `Motion detected!` and `Stop motion!`, centred on the body line of the single lines (derived). */
  motion: lineBaselineAt(BODY_SHARES.delivered) - 15,
} as const;

/** The panel width, for the shares of it below. */
const PANEL_WIDTH = MENU_PANEL.width;

/**
 * The energy dialog: a white box without frame, 51 % of the panel
 * width, centred, 13 % of the panel width high, its top at 0.30 of the body height; inside it the
 * menu selection highlight, 56 % of the box width, centred, inset 3 px from the top and the bottom;
 * the value is white and bold with a cap height of 50 % of the box height (OQ-282).
 */
export const ENERGY_BOX = {
  width: Math.round(0.51 * PANEL_WIDTH),
  height: Math.round(0.13 * PANEL_WIDTH),
  top: Math.round(bodyY(BODY_SHARES.energyBoxTop)),
  /** The highlight: its share of the box width and its inset from the top and the bottom of the box. */
  highlightShare: 0.56,
  inset: 3,
  /** Baseline of the 44 px value inside the box (31 px digits centred). */
  baseline: Math.round((Math.round(0.13 * PANEL_WIDTH) + TEXT_STYLES.energyValue.heightPx) / 2),
} as const;

/** The charge bar: frame x 67..359, 26 px high including the 2 px frame (L15-SCR-128, OQ-165). */
export const CHARGE_BAR = {
  x: 67,
  width: 292,
  /** The bar spans 0.31..0.42 of the body height; 26 px high as L15-SCR-128 says. */
  top: Math.round(bodyY(BODY_SHARES.charging.barTop)),
  height: 26,
  frame: 2,
  /** The 2 px light line on the top of the fill. */
  topLine: 2,
  /** The running value at the right of the bar: left edge and baseline (derived). */
  labelX: 367,
  labelBaseline: lineBaselineAt((BODY_SHARES.charging.barTop + BODY_SHARES.charging.barBottom) / 2),
} as const;

/** The measures of the triangle and the symbol of the shock box, relative to the panel width. */
const TRIANGLE_SIZE = { width: 48, height: 16 } as const;
const SYMBOL_RADIUS = 28.5;
const TIP_TO_SYMBOL = 4;
const SHOCK_BOX_TOP = Math.round(bodyY(BODY_SHARES.charged.boxTop));
const SHOCK_BOX_HEIGHT = Math.round(bodyY(BODY_SHARES.charged.boxBottom)) - SHOCK_BOX_TOP;
const TRIANGLE_TOP = Math.floor(
  (SHOCK_BOX_HEIGHT - TRIANGLE_SIZE.height - TIP_TO_SYMBOL - 2 * SYMBOL_RADIUS) / 2,
);

/**
 * The shock symbol box, relative to the panel (L15-SCR-128, OQ-144): the white box spans 88 % of the
 * panel width, centred, and 0.31..0.82 of the body height; the flat down triangle is 10 % of the panel
 * width wide and a third of its width high, its tip 4 px above the symbol; the symbol is a circle of
 * 12 % of the panel width; triangle and symbol are centred vertically in the box.
 */
export const SHOCK_BOX = {
  x: 28,
  width: 421,
  top: SHOCK_BOX_TOP,
  height: SHOCK_BOX_HEIGHT,
  /** The down triangle: width, height and top inside the box. */
  triangle: { ...TRIANGLE_SIZE, top: TRIANGLE_TOP },
  /** The round symbol: radius and centre y inside the box (the tip is 4 px above its top). */
  symbol: {
    radius: SYMBOL_RADIUS,
    centreY: TRIANGLE_TOP + TRIANGLE_SIZE.height + TIP_TO_SYMBOL + SYMBOL_RADIUS,
  },
} as const;

/**
 * The bolt in the round symbol: the angular bolt of the SHOCK button with the hook at the bottom,
 * in a box of 19.2 x 34 px (60 % of the circle height) centred on the symbol.
 */
export const SYMBOL_BOLT = {
  points:
    "6.6,0 18.5,0 12.4,12.8 19.2,13.2 13.2,24.7 14.4,25.6 6.8,34 4.9,26.4 6.4,25.6 7.8,19.8 0,19.4",
  width: 19.2,
  height: 34,
} as const;

/** The shock counter at the right end of the title: bolt and number, panel-local x 437..472 (screen x 600..635). */
export const SHOCK_COUNTER = {
  boltX: 437,
  boltY: 6,
  boltPoints: "10,0 1,12 6,12 3,22 15,8 9,8 13,0",
  numberRight: 472,
  numberBaseline: 27,
} as const;

const FIELD_WIDTH = Math.round(0.87 * PANEL_WIDTH);
const FIELD_HEIGHT = Math.round(0.26 * PANEL_WIDTH);

/**
 * The white picture field of the connect panels: 87 % of the panel width, centred, 26 % of the panel
 * width high (width / height about 3.3), centred on the middle of 0.31..0.83 of the body height (OQ-282).
 */
export const PICTURE_FIELD: LayoutRect = {
  x: Math.round((PANEL_WIDTH - FIELD_WIDTH) / 2),
  y: Math.round(bodyY((BODY_SHARES.fieldTop + BODY_SHARES.fieldBottom) / 2) - FIELD_HEIGHT / 2),
  width: FIELD_WIDTH,
  height: FIELD_HEIGHT,
};
