/**
 * The colours of the screen (UI-05, C3-SCR-080 to C3-SCR-083): the one place for every colour of
 * the two palettes. The names are the setup values of `display.colours`: `inverted` is the dark
 * palette (the default of every built-in profile) and `default` the light one.
 */

import type { PaletteName } from "../machine/index.js";
import type { TechnicalPriority } from "../messages/message-keys.js";

export type { PaletteName };

/** Every token of the palette table of C3-SCR-082 and C3-SCR-083. */
export interface ScreenPalette {
  /** Screen background; parameter and curve field fill. */
  readonly background: string;
  /** Status/alarm line. */
  readonly statusFill: string;
  /** Status-line texts and symbols, connection icon. */
  readonly statusText: string;
  /** Field separators, screen frame, message-line top line. */
  readonly separator: string;
  /** Softkey line in monitoring mode. */
  readonly softkeyFill: string;
  /** Softkey labels in monitoring mode. */
  readonly softkeyText: string;
  /** Greyed softkey labels in monitoring mode. */
  readonly softkeyTextGreyed: string;
  /** Message line, information and entries. */
  readonly messageInfoFill: string;
  readonly messageInfoText: string;
  /** Message line, questions. */
  readonly messageQuestionFill: string;
  readonly messageQuestionText: string;
  /** HR field, ECG curves and labels, heart symbol, 1 mV mark. */
  readonly ecg: string;
  /** SpO2 and PR fields, pleth curve, SpO2 pulse bar fill. */
  readonly spo2: string;
  readonly nibp: string;
  /** CO2 field, CO2 curve, label and fill. */
  readonly co2: string;
  /** SpO2 pulse bar outline. */
  readonly pulseBarOutline: string;
  /** Fill of the highlighted parameter or curve field. */
  readonly fieldHighlight: string;
  /** Rows of context menus, softkey context menus, main menu and submenus. */
  readonly menuRow: string;
  readonly menuText: string;
  /** The 1 px menu frame and the row dividers. */
  readonly menuFrame: string;
  readonly menuHighlight: string;
  readonly menuHighlightText: string;
  /** The context-menu row being edited. */
  readonly menuEdit: string;
  readonly menuEditText: string;
  /** Greyed rows (deferred alarm rows). */
  readonly menuTextGreyed: string;
  /** Main-menu triangles. */
  readonly menuArrow: string;
  /** Therapy panel and its softkey row in AED and manual mode. */
  readonly defibFill: string;
  readonly defibText: string;
  /** Pacer panel and its softkey row. */
  readonly pacerFill: string;
  readonly pacerText: string;
  /** Configuration dialogue title bar (not reachable in v1). */
  readonly configTitle: string;
}

/** The token names, for tests and for code that picks a colour by name. */
export type ColourToken = keyof ScreenPalette;

/** The palette of every palette name (C3-SCR-082, C3-SCR-083). */
export const SCREEN_THEME: Readonly<Record<PaletteName, ScreenPalette>> = {
  inverted: {
    background: "#000000",
    statusFill: "#3C5F78",
    statusText: "#FFFFFF",
    separator: "#3A5060",
    softkeyFill: "#40B0E8",
    softkeyText: "#002850",
    softkeyTextGreyed: "#D8F0FA",
    messageInfoFill: "#40B0E8",
    messageInfoText: "#002850",
    messageQuestionFill: "#FFFFFF",
    messageQuestionText: "#000000",
    ecg: "#7BFF7B",
    spo2: "#38B8F8",
    nibp: "#F87C78",
    co2: "#CE7DFF",
    pulseBarOutline: "#3A3D3A",
    fieldHighlight: "#7A4010",
    menuRow: "#3A5870",
    menuText: "#FFFFFF",
    menuFrame: "#C0C8D0",
    menuHighlight: "#FFA600",
    menuHighlightText: "#000000",
    menuEdit: "#FFDB3A",
    menuEditText: "#000000",
    menuTextGreyed: "#8094A4",
    menuArrow: "#FFFFFF",
    defibFill: "#E87B6E",
    defibText: "#000000",
    pacerFill: "#B3DD9B",
    pacerText: "#002000",
    configTitle: "#0000A5",
  },
  default: {
    background: "#FFFFFF",
    statusFill: "#DEDBDE",
    statusText: "#000000",
    separator: "#DEDBDE",
    softkeyFill: "#0000A5",
    softkeyText: "#FFFFFF",
    softkeyTextGreyed: "#C5C2C5",
    messageInfoFill: "#0000A5",
    messageInfoText: "#FFFFFF",
    messageQuestionFill: "#000000",
    messageQuestionText: "#FFFFFF",
    ecg: "#000000",
    spo2: "#0000A5",
    nibp: "#C50000",
    co2: "#7B00A5",
    pulseBarOutline: "#3A3D3A",
    fieldHighlight: "#FFDB3A",
    menuRow: "#DEDBDE",
    menuText: "#000000",
    menuFrame: "#C5C2C5",
    menuHighlight: "#FFA600",
    menuHighlightText: "#000000",
    menuEdit: "#FFDB3A",
    menuEditText: "#000000",
    menuTextGreyed: "#848284",
    menuArrow: "#000000",
    defibFill: "#C50000",
    defibText: "#FFFFFF",
    pacerFill: "#00A200",
    pacerText: "#FFFFFF",
    configTitle: "#0000A5",
  },
};

/** The colours of the NIBP user interface (C3-NBP-031); the tokens of C3-SCR-082 and C3-SCR-083 do not cover it. */
export interface NibpPalette {
  /** The background of the interface. */
  readonly back: string;
  /** Texts, scale labels and the frame of the R-wave indicator. */
  readonly text: string;
  /** The outline of the pressure scale. */
  readonly scale: string;
  /** The cuff bar. */
  readonly bar: string;
  /** Greyed softkey labels while the interface is open. */
  readonly greyed: string;
  /** The box of a selected or edited item: `Auto` while the interval mode is selected, the initial pressure in edit. */
  readonly boxFill: string;
  readonly boxText: string;
}

/**
 * The palettes of the NIBP user interface (C3-NBP-031): the dark palette is a
 * proposal (dark navy on sky blue, a black box with white text for a selected item).
 */
export const NIBP_THEME: Readonly<Record<PaletteName, NibpPalette>> = {
  inverted: {
    back: "#40B0E8",
    text: "#002850",
    scale: "#002850",
    bar: "#002850",
    greyed: "#B8DCEC",
    boxFill: "#000000",
    boxText: "#FFFFFF",
  },
  default: {
    back: "#0000A5",
    text: "#FFFFFF",
    scale: "#3A3D3A",
    bar: "#F7F7F7",
    greyed: "#C5C2C5",
    boxFill: "#FFFFFF",
    boxText: "#0000A5",
  },
};

/** The colours of the therapy panel that the tokens of C3-SCR-082 and C3-SCR-083 do not cover (C3-AED-025). */
export interface TherapyPalette {
  /** The fill of the energy box and of the current impedance or sync box; its content is in the panel colour. */
  readonly highlight: string;
  /** The line between the upper panel part and the instruction line. */
  readonly separator: string;
}

/**
 * The palettes of the therapy panel (C3-AED-025, C3-MAN-059): the dark palette fills the
 * highlights `#0D1115` and draws the separator `#BD4F40`, the light palette is white on the red
 * panel. The text, the outlines, the charge bar and the pie are the text colour of the panel
 * (`defibText`; C3-AED-025 wins over the `#0D1115` of C3-MAN-059, OQ-779).
 */
export const THERAPY_THEME: Readonly<Record<PaletteName, TherapyPalette>> = {
  inverted: { highlight: "#0D1115", separator: "#BD4F40" },
  default: { highlight: "#FFFFFF", separator: "#FFFFFF" },
};

/** The fill and the text of a technical alarm text in the status/alarm line (C3-ALM-005, OQ-634). */
export interface AlarmColours {
  readonly fill: string;
  readonly text: string;
}

/** The colours of a technical text by priority and palette (C3-ALM-005, OQ-634). */
export const ALARM_COLOURS: Readonly<
  Record<PaletteName, Readonly<Record<TechnicalPriority, AlarmColours>>>
> = {
  inverted: {
    high: { fill: "#E89088", text: "#2B2220" },
    medium: { fill: "#F0D040", text: "#000000" },
    low: { fill: "#40B0E8", text: "#002850" },
  },
  default: {
    high: { fill: "#C50000", text: "#FFFFFF" },
    medium: { fill: "#F0D040", text: "#000000" },
    low: { fill: "#0000A5", text: "#FFFFFF" },
  },
};

/**
 * The screens that do not depend on the palette: splash, blank and shutdown image (OQ-575). The
 * colours of the wordmark, the module symbols and the grey lines are working values (OQ-530).
 */
export const FIXED_COLOURS = {
  /** The splash screen and the blank screen of the start-up, and the undrawn rest of the progressive draw (C3-PWR-010, C3-PWR-011). */
  white: "#FFFFFF",
  /** The dark screen of a device that is off and during the first seconds of the start-up (C3-PWR-010); also the plain black of the header bar of the destination dialog (C3-TX-003). */
  glass: "#000000",
  /** The shutdown image (C3-PWR-026). */
  shutdownBackground: "#CCCCCC",
  /** The neutral wordmark `MonitorC3`. */
  wordmark: "#3C3C3C",
  /** The three round module symbols of the splash screen (C3-PWR-011). */
  moduleSymbol: "#D02020",
  /** The three grey status lines of the splash screen and `Shutdown...` (C3-PWR-011, C3-PWR-026). */
  statusGrey: "#808080",
} as const;

/** The colour roles of the 12-lead ECG patient dialog (C3-L12-027, OQ-840). */
export interface Ecg12DialogPalette {
  /** The body of the window around the rows. */
  readonly body: string;
  /** The rows. */
  readonly row: string;
  /** The text on a row. */
  readonly rowText: string;
  /** The white text of the title bar (bold) and of the header bar of the destination dialog (regular). */
  readonly titleText: string;
  /** The black header bar of the list of the destination dialog (C3-TX-003), as the black group headers of the configuration dialogue. */
  readonly headerBar: string;
}

/**
 * The palettes of the 12-lead ECG patient dialog (C3-L12-027): the light palette has the
 * body `#DEDBDE` and white rows with black text; the dark palette swaps them as the tokens allow,
 * the body in `background` and the rows in `menuRow` with `menuText` (OQ-840). The highlighted row
 * and the row in edit use `menuHighlight` and `menuEdit` of the screen tokens.
 */
export const ECG12_DIALOG_THEME: Readonly<Record<PaletteName, Ecg12DialogPalette>> = {
  inverted: {
    body: SCREEN_THEME.inverted.background,
    row: SCREEN_THEME.inverted.menuRow,
    rowText: SCREEN_THEME.inverted.menuText,
    titleText: FIXED_COLOURS.white,
    headerBar: FIXED_COLOURS.glass,
  },
  default: {
    body: SCREEN_THEME.default.menuRow,
    row: SCREEN_THEME.default.background,
    rowText: SCREEN_THEME.default.menuText,
    titleText: FIXED_COLOURS.white,
    headerBar: FIXED_COLOURS.glass,
  },
};
