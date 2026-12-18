import type { PaletteName } from "./theme.js";

/** The colours of the placement picture (C3-PAC-004, "Colours" of 09-pacing). */
export interface PlacementPalette {
  /** The window behind the drawing. */
  readonly window: string;
  /** The lines of the torso and the dashed cable. */
  readonly lines: string;
  /** The front pad, filled. */
  readonly frontPad: string;
  /** The hatching of the rear pad on the window. */
  readonly rearPad: string;
}

/** The colours of the pacer panel that the tokens of C3-SCR-082 and C3-SCR-083 do not cover (C3-PAC-083). */
export interface PacerPalette {
  /** The 1 px outline of a value box and the divider above the instruction line. */
  readonly outline: string;
  /** The fill of the selected value box. */
  readonly selectedFill: string;
  /** The value in the selected value box. */
  readonly selectedValue: string;
  /** A plain softkey label. */
  readonly label: string;
  /** A greyed softkey label. */
  readonly labelGreyed: string;
  /** The box of a tab. */
  readonly tabFill: string;
  /** The label on a tab. */
  readonly tabLabel: string;
  /** The spike of a delivered pulse. */
  readonly spike: string;
  readonly placement: PlacementPalette;
}

/**
 * The colours of the pacer panel by palette (09-pacing "Colours", C3-PAC-083). The dark values
 * are proposals (OQ-729). The panel fill and the text colour of the panel are the tokens `pacerFill` and
 * `pacerText`; `STIM` and the lozenges use the ECG colour of the palette. The light palette does not
 * name the blue of the hatching of the rear pad: pure blue, as the front pad is pure red (OQ-820).
 */
export const PACER_THEME: Readonly<Record<PaletteName, PacerPalette>> = {
  inverted: {
    outline: "#3A7A3A",
    selectedFill: "#05100E",
    selectedValue: "#B3DD9B",
    label: "#2F6B2F",
    labelGreyed: "#93B78A",
    tabFill: "#05100E",
    tabLabel: "#B3DD9B",
    spike: "#A0C0A0",
    placement: { window: "#000000", lines: "#C8C8C8", frontPad: "#E03020", rearPad: "#3060C0" },
  },
  default: {
    outline: "#FFFFFF",
    selectedFill: "#FFFFFF",
    selectedValue: "#00A200",
    label: "#FFFFFF",
    labelGreyed: "#C5C2C5",
    tabFill: "#FFFFFF",
    tabLabel: "#00A200",
    spike: "#00A200",
    placement: { window: "#FFFFFF", lines: "#000000", frontPad: "#FF0000", rearPad: "#0000FF" },
  },
};
