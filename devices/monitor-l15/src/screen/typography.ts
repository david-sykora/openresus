/**
 * The text classes of the screen (L15-SCR-100 to L15-SCR-105, L15-SCR-062):
 * the font face, the em size in px, the letter spacing in em and the digit or
 * cap height. Every text of the screen names one of these classes.
 */

/** The two bundled faces: Noto Sans ExtraCondensed Bold and Noto Sans Condensed Medium. */
export type FontFace = "bold" | "medium";

/** One text class. */
export interface TextStyle {
  readonly face: FontFace;
  /** em size in px. */
  readonly sizePx: number;
  /** Letter spacing in em. */
  readonly spacingEm: number;
  /** Digit or cap height in px. */
  readonly heightPx: number;
}

/** The ID of a text class. */
export type TextStyleId =
  | "hrValue"
  | "largeValue"
  | "header"
  | "time"
  | "smallValue"
  | "channelLabel"
  | "menuItem"
  | "panelLine"
  | "energyValue"
  | "message"
  | "menuTitle"
  | "passcodeDigit"
  | "panelTimer"
  | "splashName"
  | "splashSubtitle"
  | "splashLine";

/** The text classes by ID. */
export const TEXT_STYLES: Readonly<Record<TextStyleId, TextStyle>> = {
  /** L15-SCR-100: HR value, 52 px, digits 37 px. */
  hrValue: { face: "bold", sizePx: 52, spacingEm: 0.04, heightPx: 37 },
  /** L15-SCR-100: SpO2, CO2, pressures, NIBP and TEMP values, 46 px, digits 33 px. */
  largeValue: { face: "bold", sizePx: 46, spacingEm: 0.04, heightPx: 33 },
  /** L15-SCR-101: header label and unit, 13 px, cap height 9 px. */
  header: { face: "bold", sizePx: 13, spacingEm: 0.05, heightPx: 9 },
  /** L15-SCR-101: time, 14 px, cap height 10 px. */
  time: { face: "bold", sizePx: 14, spacingEm: 0.05, heightPx: 10 },
  /** L15-SCR-102: small values (RR, MAP, countdown) and the energy of the tile, 18 px. */
  smallValue: { face: "bold", sizePx: 18, spacingEm: 0.03, heightPx: 13 },
  /** L15-SCR-103: channel labels, 15 px. */
  channelLabel: { face: "bold", sizePx: 15, spacingEm: 0.04, heightPx: 11 },
  /** L15-SCR-104: menu items, values, dialog and panel text, 25 px. */
  menuItem: { face: "medium", sizePx: 25, spacingEm: -0.007, heightPx: 18 },
  /** L15-SCR-112: the lines of the Manual Mode panels, regular condensed 23 px; ink widths 27..51.5 % of the panel width. */
  panelLine: { face: "medium", sizePx: 23, spacingEm: -0.007, heightPx: 17 },
  /** L15-SCR-128: the value of the energy dialog, bold, digits 31 px high = 50 % of its 62 px box (OQ-282). */
  energyValue: { face: "bold", sizePx: 44, spacingEm: 0.04, heightPx: 31 },
  /** L15-SCR-104: message text, 20 px (OQ-231). */
  message: { face: "medium", sizePx: 20, spacingEm: -0.007, heightPx: 14 },
  /** L15-SCR-105: menu and panel title, 26 px. */
  menuTitle: { face: "medium", sizePx: 26, spacingEm: -0.007, heightPx: 19 },
  /** L15-SCR-126: the digits of the passcode box, bold; the cap height is 5.8 % of the panel width = 27 px, so the size is 38 px. */
  passcodeDigit: { face: "bold", sizePx: 38, spacingEm: 0.04, heightPx: 27 },
  /** L15-SCR-128: the large timer of the CPR panels, bold 68 px, digits 49 px = 10.4 % of the panel width. */
  panelTimer: { face: "bold", sizePx: 68, spacingEm: 0.04, heightPx: 49 },
  /** L15-SCR-131: product name, 67 px bold, digits y 222..270. */
  splashName: { face: "bold", sizePx: 67, spacingEm: 0.04, heightPx: 48 },
  /** L15-SCR-131: subtitle, 28 px, y 276..296 (OQ-232). */
  splashSubtitle: { face: "bold", sizePx: 28, spacingEm: 0.04, heightPx: 20 },
  /** L15-SCR-131: the lines under the panel, y 366..386 (OQ-232). */
  splashLine: { face: "medium", sizePx: 28, spacingEm: -0.007, heightPx: 20 },
};

/** Alignment of a text at its `x`. */
export type TextAnchor = "start" | "middle" | "end";

/**
 * The letter spacing of a style in px.
 *
 * @param style - A text class.
 * @returns The spacing in px.
 */
export function spacingPx(style: TextStyle): number {
  return style.sizePx * style.spacingEm;
}

/**
 * Corrects the x position of a text for the spacing after its last glyph, which
 * the browser adds to the advance: the text then ends (or is centred) where the
 * layout says.
 *
 * @param style - A text class.
 * @param anchor - Alignment of the text at `x`.
 * @param x - The position of the layout.
 * @returns The x to draw at.
 */
export function anchoredX(style: TextStyle, anchor: TextAnchor, x: number): number {
  const spacing = spacingPx(style);
  switch (anchor) {
    case "start":
      return x;
    case "middle":
      return x + spacing / 2;
    case "end":
      return x + spacing;
  }
}

/**
 * The text class with this ID.
 *
 * @param id - A text class ID.
 * @returns The class.
 */
export function textStyleOf(id: TextStyleId): TextStyle {
  return new Map(Object.entries(TEXT_STYLES)).get(id) ?? TEXT_STYLES.menuItem;
}

/**
 * Advance widths of the glyphs that the value box of the pacing dialog sets in the bold face, in
 * em, measured on the bundled font (`NotoSans-ExtraCondensedBold.ttf`, 1000 units per em): the
 * tabular figures (the slashed zero is wider by 8 units), the space and the letters of `PPM` and `mA`.
 * Kerning is not applied.
 */
const BOLD_ADVANCE_EM: ReadonlyMap<string, number> = new Map([
  ["0", 0.469],
  ["1", 0.461],
  ["2", 0.461],
  ["3", 0.461],
  ["4", 0.461],
  ["5", 0.461],
  ["6", 0.461],
  ["7", 0.461],
  ["8", 0.461],
  ["9", 0.461],
  [" ", 0.18],
  ["P", 0.49],
  ["M", 0.772],
  ["m", 0.747],
  ["A", 0.526],
]);

/**
 * Advance widths of the glyphs that the value cell of the 12-lead prompts sets in the medium face, in
 * em, measured on the bundled font (`NotoSans-CondensedMedium.ttf`, 1000 units per em): the hyphen
 * and the letters of `Female` and `Male`. Kerning is not applied.
 */
const MEDIUM_ADVANCE_EM: ReadonlyMap<string, number> = new Map([
  ["-", 0.295],
  ["F", 0.435],
  ["e", 0.473],
  ["m", 0.775],
  ["a", 0.473],
  ["l", 0.235],
  ["M", 0.789],
]);

/** The advance of a glyph not in the table of its face: that of a figure (the figures of both faces are tabular). */
const FIGURE_ADVANCE_EM: Readonly<Record<FontFace, number>> = { bold: 0.461, medium: 0.478 };

/** The glyph advances of each face. */
const ADVANCE_TABLES: Readonly<Record<FontFace, ReadonlyMap<string, number>>> = {
  bold: BOLD_ADVANCE_EM,
  medium: MEDIUM_ADVANCE_EM,
};

/**
 * The width of a text set in a class, from the glyph advances of its face and the letter spacing;
 * the spacing after the last glyph is not part of it, as the anchoring of `ScreenText` takes it off.
 *
 * @param id - A text class; the glyphs of the pacing dialog (bold) and of the 12-lead prompts (medium) have advances, any other glyph counts as a figure.
 * @param text - The text.
 * @returns The width in px.
 */
export function textWidthPx(id: TextStyleId, text: string): number {
  const style = textStyleOf(id);
  const table = ADVANCE_TABLES[style.face];
  const figure = FIGURE_ADVANCE_EM[style.face];
  const glyphs = Array.from(text);
  const advances = glyphs.reduce((sum, glyph) => sum + (table.get(glyph) ?? figure), 0);
  return advances * style.sizePx + Math.max(0, glyphs.length - 1) * spacingPx(style);
}
