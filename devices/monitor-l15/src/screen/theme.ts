import type { VitalAreaId } from "./vital-layout.js";

/**
 * The colours of the screen (L15-SCR-110, L15-SCR-111, L15-SCR-112): the one
 * place for every colour, in full colour and in high contrast. Colours the
 * specification does not give are marked with their open question.
 */

/** The display mode (L15-SCR-006). */
export type ScreenMode = "fullColour" | "highContrast";

/** Colour of the value and of the header text of one vital area. */
export interface AreaColours {
  readonly value: string;
  readonly header: string;
}

/** Trace colours by waveform. */
export interface TraceColours {
  readonly ecg: string;
  readonly spo2: string;
  readonly co2: string;
}

/** The palette of the home screen in one display mode. */
export interface ScreenPalette {
  readonly background: string;
  /** Status bar, header bands and the bars behind them. */
  readonly band: string;
  /** Text on the bands that has no area colour: the time. */
  readonly bandText: string;
  readonly divider: string;
  /** Lead and size label of channel 1, in the trace colour (L15-SCR-015). */
  readonly leadLabel: string;
  readonly baselineDash: string;
  /** The colours of the dashed baselines of disconnected channels: the channel colour, grey in high contrast (L15-SCR-090). */
  readonly baselines: TraceColours;
  /** The thin zero line of an active CO2 channel before the first breath (L15-SCR-092, OQ-274). */
  readonly co2ZeroLine: string;
  /** The colours of the waveform traces (L15-SCR-110, L15-SCR-111). */
  readonly traces: TraceColours;
  /** The pace marker and the sense bar of channel 1: pale green-white, the trace colour in high contrast (L15-PAC-013, OQ-344). */
  readonly paceMarker: string;
  readonly heart: string;
  readonly messageBar: string;
  readonly messageText: string;
  readonly areas: Readonly<Record<VitalAreaId, AreaColours>>;
  /** Areas whose waveform is not shown (L15-SCR-031). */
  readonly grey: AreaColours;
}

const TIME_YELLOW = "#E8EB08";
const WHITE = "#FFFFFF";
const BLACK = "#000000";

const GREY_FULL: AreaColours = { value: "#BEBCBA", header: "#D1D2D2" };
const P1_FULL: AreaColours = { value: TIME_YELLOW, header: TIME_YELLOW };

/** L15-SCR-110: full colour. P2 follows P1 (OQ-119). */
export const FULL_COLOUR_PALETTE: ScreenPalette = {
  background: "#11100E",
  band: "#2E2C2C",
  bandText: TIME_YELLOW,
  divider: "#2E2C2C",
  leadLabel: "#74C62C",
  baselineDash: "#74C62C",
  baselines: { ecg: "#74C62C", spo2: "#77ABDF", co2: "#F69C3A" },
  co2ZeroLine: "#3A3A3A",
  traces: { ecg: "#74C62C", spo2: "#77ABDF", co2: "#F69C3A" },
  paceMarker: "#E0F5D8",
  heart: "#74C62C",
  messageBar: "#2E2C2C",
  messageText: TIME_YELLOW,
  areas: {
    hr: { value: "#74C62C", header: "#53BD36" },
    spo2: { value: "#95C0E8", header: "#92DBEB" },
    co2: { value: "#F69B39", header: "#F5A03C" },
    p1: P1_FULL,
    p2: P1_FULL,
    temp: GREY_FULL,
    nibp: GREY_FULL,
  },
  grey: GREY_FULL,
};

const HIGH_CONTRAST_AREA: AreaColours = { value: BLACK, header: WHITE };

/** L15-SCR-111: high contrast; the time and the heart are white on the dark band (OQ-233). */
export const HIGH_CONTRAST_PALETTE: ScreenPalette = {
  background: WHITE,
  band: "#30335E",
  bandText: WHITE,
  divider: "#E0E0E0",
  leadLabel: "#707070",
  baselineDash: "#B0B0B0",
  baselines: { ecg: "#B0B0B0", spo2: "#B0B0B0", co2: "#B0B0B0" },
  co2ZeroLine: "#B0B0B0",
  traces: { ecg: BLACK, spo2: BLACK, co2: BLACK },
  paceMarker: BLACK,
  heart: WHITE,
  messageBar: "#2A2F56",
  messageText: WHITE,
  areas: {
    hr: HIGH_CONTRAST_AREA,
    spo2: HIGH_CONTRAST_AREA,
    co2: HIGH_CONTRAST_AREA,
    p1: HIGH_CONTRAST_AREA,
    p2: HIGH_CONTRAST_AREA,
    temp: HIGH_CONTRAST_AREA,
    nibp: HIGH_CONTRAST_AREA,
  },
  grey: HIGH_CONTRAST_AREA,
};

/**
 * The palette of a display mode.
 *
 * @param mode - The display mode.
 * @returns The palette of the home screen.
 */
export function paletteOf(mode: ScreenMode): ScreenPalette {
  return mode === "highContrast" ? HIGH_CONTRAST_PALETTE : FULL_COLOUR_PALETTE;
}

/**
 * The colours of one area in a palette; a grey area uses the grey colours (L15-SCR-031).
 *
 * @param palette - The palette of the display mode.
 * @param id - The area.
 * @param coloured - The area uses the colour of its waveform.
 * @returns The value and header colours.
 */
export function areaColours(
  palette: ScreenPalette,
  id: VitalAreaId,
  coloured: boolean,
): AreaColours {
  const own = new Map(Object.entries(palette.areas)).get(id);
  return coloured && own !== undefined ? own : palette.grey;
}

/** The colours of the status tiles; they keep their full-colour look in both modes (L15-SCR-111). */
export const TILE_COLOURS = {
  /** Vertical gradient from top to bottom (L15-SCR-070). */
  gradientTop: "#CCCAC9",
  gradientBottom: "#999996",
  /** The 1 px lighter top edge (OQ-233). */
  topEdge: "#E4E3E2",
  /** Text on the tile: the well number, the energy (OQ-233). */
  text: "#100F0D",
  /** Boxed well number: white on black (L15-SCR-013). */
  numberBox: "#000000",
  numberOnBox: WHITE,
  /** Battery body and unused bar slots (L15-SCR-071). */
  batteryBody: "#000000",
  slot: "#6B6B6B",
  charged: "#2CAD42",
  low: "#D7E30D",
  veryLow: "#EA1C25",
  unrecognised: "#EA1C25",
  absent: "#707374",
  /** Wireless tile (L15-SCR-012). */
  wirelessLit: "#9BDFEC",
  wirelessUnlit: "#000000",
  wirelessRing: "#19236C",
  wirelessSquare: "#395BA9",
  wirelessSquareEdge: "#19236C",
  wirelessGlyph: WHITE,
  wirelessDisabled: "#E02020",
  /** Energy bolt (L15-SCR-072): black, outlined (outline colour OQ-233). */
  bolt: "#000000",
  boltOutline: WHITE,
  /** Alarm bell cross while alarms are off (L15-SCR-021, OQ-233). */
  bellCross: "#E02020",
} as const;

/** The outline of the speed dial: time yellow in both modes (L15-SCR-054, OQ-233). */
export const OUTLINE_COLOUR = TIME_YELLOW;

/** The colours of the boot frames and the splash screen (L15-SCR-131, L15-PWR-001). */
export const BOOT_COLOURS = {
  whiteFrame: WHITE,
  splashBackground: "#000000",
  splashPanel: "#4A4A4A",
  /** The red square mark and its 3 px white border (the red is OQ-233). */
  markFill: "#E02020",
  markBorder: WHITE,
  text: WHITE,
  selfTest: TIME_YELLOW,
} as const;

/** L15-SCR-112: menus and dialogs, the same in both modes. */
export const MENU_COLOURS = {
  frame: "#100F0E",
  titleBar: "#2F2D2E",
  titleText: "#ECEE27",
  body: "#A7A7A6",
  rowLine: "#100F0E",
  titleRule: "#414141",
  text: "#100F0D",
  /** The text of a row that cannot be selected (L15-REP-021, OQ-379). */
  disabledText: "#6B6C6D",
  selectedRow: WHITE,
  highlight: "#2A3686",
  highlightText: WHITE,
  confirmBody: "#A5A6A4",
  buttonGrey: "#A5A6A4",
  therapyBody: "#555658",
} as const;

/** The coloured box of the SpO2 area (L15-SPO-006: light blue for COHb and MetHb, L15-SPO-009: red for an advisory). */
export const SPO2_BOX_COLOURS = {
  view: "#66B8FE",
  advisory: "#FF3765",
  /** The number of a box; the advisory number toggles between this and {@link SPO2_BOX_COLOURS.numberLight} (OQ-264). */
  number: "#1A1A1A",
  numberLight: WHITE,
} as const;

/** The colours of the therapy panels (L15-SCR-112, L15-SCR-128); the ones the specification does not give are derived (marked). */
export const THERAPY_COLOURS = {
  /** Body and text of the Manual Mode panels: a medium grey with dark text (L15-SCR-112, OQ-144). */
  manualBody: "#707173",
  manualText: MENU_COLOURS.text,
  /** Body and text of the AED Mode panels. */
  aedBody: MENU_COLOURS.therapyBody,
  aedText: WHITE,
  /** Charge bar: fill, the 2 px top line of the fill and the track (L15-SCR-112, OQ-165). */
  chargeFill: "#F46A17",
  chargeTop: "#FCCF9A",
  chargeTrack: "#100F0D",
  /** Frame of the charge bar (the menu frame colour, derived). */
  chargeFrame: MENU_COLOURS.frame,
  /** Shock symbol box: white, with the dark triangle and the red round symbol with its white bolt (L15-SCR-128). */
  boxFill: WHITE,
  triangle: "#100F0D",
  shockRed: "#EF4B5F",
  shockBolt: WHITE,
  /** Value of the energy dialog: white digits on the list highlight. */
  energyBox: WHITE,
  energyHighlight: MENU_COLOURS.highlight,
  energyText: WHITE,
  /** The shock counter in the title bar: a yellow bolt and the number in the title colour. */
  counter: MENU_COLOURS.titleText,
  /** Picture field: white, with black line drawings. */
  pictureField: WHITE,
  /** The device drawing of `Connect cable`: black lines and the grey-blue screen (OQ-282). */
  deviceLine: "#000000",
  /** Pads of `Connect electrodes`, the torso line and the cable plug (OQ-282). */
  padRed: "#EF4B5F",
  torsoLine: "#3A3A3A",
  plugFill: "#C0C4D8",
  /** The connector disc and the arrow of `Connect cable` (OQ-282). */
  connectorRed: "#EF4B5F",
  arrowRed: "#EF4B5F",
  connectorLine: "#000000",
  pictureScreen: "#A3A9C2",
  /** The dimming of the whole screen at the discharge (derived). */
  dim: BLACK,
  /** The blank screen of the synchronised discharge: black, HR and SpO2 values too (L15-SYN-008, SC-047). */
  blank: BLACK,
} as const;

/** Opacity of the dimming layer at the discharge, 0 to 1 (derived). */
export const DISCHARGE_DIM_OPACITY = 0.55;

/**
 * The colours of the pacing dialog (L15-SCR-129, L15-SCR-112, OQ-144): the frame, the title bar and
 * the yellow header fields of the menus, the grey body of the Manual Mode panels with dark text,
 * the white value box with the list highlight behind white bold digits.
 */
export const PACING_COLOURS = {
  frame: MENU_COLOURS.frame,
  titleBar: MENU_COLOURS.titleBar,
  titleRule: MENU_COLOURS.titleRule,
  field: MENU_COLOURS.titleText,
  body: THERAPY_COLOURS.manualBody,
  label: THERAPY_COLOURS.manualText,
  valueBox: WHITE,
  highlight: MENU_COLOURS.highlight,
  value: WHITE,
} as const;
