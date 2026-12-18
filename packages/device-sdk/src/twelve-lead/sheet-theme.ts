/**
 * Colours of the 12-lead view (TL-04): the view does not follow the dark theme and uses no device
 * colours.
 */
export interface SheetColours {
  /** The paper. */
  readonly paper: string;
  /** The 1 mm grid lines. */
  readonly gridMinor: string;
  /** The 5 mm grid lines. */
  readonly gridMajor: string;
  /** The trace, the labels and the dashed lead-off line. */
  readonly ink: string;
  /** The scrim over the whole device page. */
  readonly scrim: string;
  /** The border of the records button, the list and the close button. */
  readonly border: string;
}

/** The colour tokens of the 12-lead view. The CSS module of the view repeats the scrim and border values. */
export const SHEET_COLOURS: SheetColours = {
  paper: "#ffffff",
  gridMinor: "#f6c4cf",
  gridMajor: "#e48a9f",
  ink: "#000000",
  scrim: "rgba(0, 0, 0, 0.5)",
  border: "#333333",
};

/** Line widths and the dash of the lead-off line, in stage px. */
export interface SheetStrokes {
  /** The 1 mm grid lines. */
  readonly gridMinor: number;
  /** The 5 mm grid lines. */
  readonly gridMajor: number;
  /** The trace and the calibration pulse. */
  readonly trace: number;
  /** The dashed lead-off line. */
  readonly dashed: number;
  /** Length of a dash and of the gap between two dashes. */
  readonly dash: number;
}

/** The stroke widths of the 12-lead view. */
export const SHEET_STROKES: SheetStrokes = {
  gridMinor: 1,
  gridMajor: 2,
  trace: 2,
  dashed: 2,
  dash: 6,
};

/** Height of every button of the view (the records button, the list rows and the close button), in stage px. */
export const BUTTON_HEIGHT_PX = 44;

/** Font size of the lead labels and the header, in stage px. */
export const SHEET_FONT_SIZE_PX = 24;
