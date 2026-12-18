import type { LayoutRect } from "@openresus/device-sdk";

/**
 * Geometry of the panels, dialogs and the splash screen (L15-SCR-120 to
 * L15-SCR-127, L15-SCR-130, L15-SCR-131). Coordinates inside a panel are
 * panel-local (origin at the panel's top left corner, inside the frame);
 * values the specification does not give are derived from the stated rows and
 * marked "derived".
 */

/** The menu panel over channels 2 and 3: 477 x 269 px at x 163..640, y 155..424 (L15-SCR-120). */
export const MENU_PANEL: LayoutRect = { x: 163, y: 155, width: 477, height: 269 };

/** Common measures of the menu panel (L15-SCR-120). */
export const PANEL = {
  /** Frame width. */
  frame: 2,
  /** Title bar height. */
  titleBar: 34,
  /** Rule under the title bar: 2 px dark, then 1 px light. */
  titleRuleDark: 2,
  titleRuleLight: 1,
  /** Title baseline: the 19 px caps centred in the 34 px bar (derived). */
  titleBaseline: 27,
  /** First row top, row pitch and row line width. */
  rowTop: 48,
  rowPitch: 30,
  rowLine: 1,
  /** Baseline of a 25 px text inside a row of 30 px (derived: 18 px caps centred). */
  rowBaseline: 24,
  /** The two columns, x 13..238 and x 240..465. */
  leftColumn: { x: 13, width: 225 },
  rightColumn: { x: 240, width: 225 },
} as const;

/** Command list (L15-SCR-121): text inset inside the row. */
export const COMMAND_LIST = { insetLeft: 12, insetRight: 24 } as const;

/** Label / value list (L15-SCR-122). */
export const LABEL_VALUE_LIST = {
  /** 1 px divider at x 237. */
  dividerX: 237,
  /** Value text at x 265. */
  valueX: 265,
  /** Label inset inside the left column (as L15-SCR-121). */
  labelInset: 12,
  /** Selected row: white with a black 2 px frame. */
  selectedFrame: 2,
  /** Editable value marker: black triangle 10 x 12 px at x 238..250. */
  marker: { x: 238, width: 10, height: 12, offsetY: 9 },
} as const;

/** Drop-down list (L15-SCR-123). */
export const DROP_DOWN = {
  /** Over the value column: x 241..465. */
  x: 241,
  width: 224,
  frame: 2,
  entryPitch: 28,
  maxVisible: 7,
  /** Marker of the highlighted entry: white triangle at x 244 (10 x 12 px). */
  markerX: 244,
  markerWidth: 10,
  markerHeight: 12,
  /** Entry text x and baseline offset inside an entry of 28 px (derived). */
  textX: 262,
  textBaseline: 22,
  /** More-entries triangle, bottom right, 14 x 10 px (derived). */
  moreWidth: 14,
  moreHeight: 10,
  moreRight: 12,
  moreBottom: 8,
} as const;

/** Value bar (L15-SCR-124): 11 ascending steps, 11 to 40 px high (width and pitch derived, OQ-234). */
export const VALUE_BAR = {
  steps: 11,
  firstX: 265,
  stepWidth: 16,
  stepPitch: 18,
  minHeight: 11,
  maxHeight: 40,
  outline: 1,
} as const;

/** Character entry (L15-SCR-125): rows of 35 px; the row positions are derived from the 35 px pitch. */
export const CHARACTER_ENTRY = {
  rowPitch: 35,
  fieldRowTop: 48,
  alphabetRowTop: 83,
  digitRowTop: 118,
  commandsTop: 153,
  /** Left edge and width of the row area (the two columns together). */
  x: 13,
  width: 452,
  /** Underscores of the field line and the block cursor (derived). */
  underscoreWidth: 12,
  underscoreGap: 4,
  cursorWidth: 12,
  cursorHeight: 22,
  fieldTextInset: 8,
  /** Where the underscores start, right of the field label (derived: the widest label fits). */
  fieldValueOffset: 170,
  /** Baseline of 25 px text inside a 35 px row, underscore top and cursor top (derived). */
  fieldBaseline: 26,
  underscoreTop: 28,
  cursorTop: 5,
} as const;

/**
 * The body of the Manual access dialogs: from below the rules under the title (y 37) to the bottom
 * frame of the 269 px panel (y 267). The positions below are shares of this height.
 */
const DIALOG_BODY = { top: 37, height: 230 } as const;

/**
 * The positions of the lines of the Manual access dialogs as shares of the body height: the line
 * `Enter Manual Mode?` (ink centred on 0.27, ink width 40 % of the panel width) and the footer (ink
 * centred on 0.91, ink width 53 %). Both are set in the `panelLine` class (23 px).
 */
export const DIALOG_SHARES = { line: 0.27, footer: 0.91 } as const;

/** The y of a share of the body of a dialog, plus `offset` from the centre of the ink to the baseline. */
function dialogY(share: number, offset: number): number {
  return Math.round(DIALOG_BODY.top + share * DIALOG_BODY.height + offset);
}

/**
 * Baseline of a `panelLine` line whose capitals are centred on `DIALOG_SHARES.line`: half the 17 px
 * cap height under the centre (derived).
 */
const DIALOG_LINE_BASELINE = dialogY(DIALOG_SHARES.line, 8.5);

/**
 * Passcode entry (L15-SCR-126): a white box 120 x 49 px centred under the prompt. The prompt is the
 * title line of the dialog at its share; the box 20 px under its baseline and the message
 * under the box are derived.
 */
export const PASSCODE_ENTRY = {
  promptBaseline: DIALOG_LINE_BASELINE,
  box: { width: 120, height: 49, top: DIALOG_LINE_BASELINE + 20 },
  digits: 4,
  underline: 2,
  /** Underline top and digit baseline inside the 49 px box: the 27 px digits are centred on it (derived). */
  underlineTop: 43,
  digitBaseline: 38,
  /** An accepted digit is a dot: its radius is a quarter of the 27 px digit height (derived). */
  dotRadius: 7,
  /** The message under the box (SC-037): baseline 38 px under the box bottom (derived). */
  messageBaseline: DIALOG_LINE_BASELINE + 20 + 49 + 38,
} as const;

/** Confirmation dialog (L15-SCR-127). */
export const CONFIRM_DIALOG = {
  /** Panel-local button boxes: x 14..239 and 241..465, y 154..189. */
  buttonY: 154,
  buttonHeight: 35,
  yesX: 14,
  noX: 241,
  yesWidth: 225,
  noWidth: 224,
  /** Baselines of the centred body lines (derived: 32 px pitch from the first row). */
  firstLineBaseline: 78,
  linePitch: 32,
  /** Footer `Push Speed Dial to confirm`, centred near the bottom (derived). */
  footerBaseline: 238,
  buttonBaseline: 24,
} as const;

/**
 * Where the confirmation of the Manual mode (SC-035) puts its line and its footer: at the
 * shares of the body (`DIALOG_SHARES`), in the 23 px `panelLine` class. The footer baseline is
 * 6 px under its ink centre (the ink includes the descender of `p`).
 */
export const MANUAL_CONFIRM_PLACEMENT = {
  firstLineBaseline: DIALOG_LINE_BASELINE,
  footerBaseline: dialogY(DIALOG_SHARES.footer, 6),
} as const;

/** Full-screen panels (L15-SCR-130): the whole 640 x 480 screen. */
export const FULL_PANEL = {
  titleBar: 34,
  /** Columns x 30..320 and 321..611, rows from y 64 with 35 px pitch. */
  leftColumn: { x: 30, width: 290 },
  rightColumn: { x: 321, width: 290 },
  rowTop: 64,
  rowPitch: 35,
  rowBaseline: 25,
  /** Text inset inside a row (derived, as the menu rows). */
  textInset: 12,
  /** Footer baseline, 18 px caps above the bottom edge (derived). */
  footerBaseline: 458,
} as const;

/** The splash screen (L15-SCR-131). */
export const SPLASH = {
  panel: { x: 59, y: 42, width: 522, height: 291 } satisfies LayoutRect,
  mark: { x: 259, y: 77, width: 120, height: 119, border: 3 },
  /** Centre line of the panel, product name baseline (y 222..270) and subtitle baseline (y 276..296). */
  centreX: 320,
  nameBaseline: 270,
  subtitleBaseline: 296,
  /** `Self Test in progress...` at x 60, y 366..386; the version line under it (derived, OQ-232). */
  linesX: 60,
  selfTestBaseline: 386,
  versionBaseline: 422,
} as const;

/**
 * The `Lead` and `Size` menus (L15-ECG-012): a column at the top right over the
 * lead label, x 525..637. The title bar y 52..76 and the item pitch of 22 px are
 * given; the frame, the text size and the baselines are derived (OQ-267).
 */
export const LIST_MENU = {
  x: 525,
  width: 112,
  titleTop: 52,
  titleHeight: 24,
  /** Frame width around the column. */
  frame: 2,
  itemPitch: 22,
  /** Baseline of the title in the title bar and of an item in its row (18 px bold, caps 13 px centred). */
  titleBaseline: 19,
  itemBaseline: 17,
} as const;
