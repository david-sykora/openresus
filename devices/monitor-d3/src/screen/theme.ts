/**
 * The colours of the device (UI-05): the one place for every colour, for the screen and for the
 * lit parts of the front face (D3-CTL-006). The colour tokens of the main screen are the two
 * palettes of `SCREEN_THEME.palettes`; their shape is `PaletteColours` of `palette.ts`.
 */

import type { PaletteColours } from "./palette.js";

export type { PaletteColours } from "./palette.js";

/** The full-colour palette: the "Full colour" column of 02 (D3-SCR-086). */
const FULL_COLOUR: PaletteColours = {
  background: "#000000",
  separator: "#1C3A66",
  text: "#FFFFFF",
  focus: "#FFFFFF",
  focusInner: "#000A78",
  focusEditFill: "#0049A0",
  focusEditText: "#FFFFFF",
  ecg: "#55E850",
  ecgDim: "#2F842E",
  spo2: "#10E0F0",
  spo2Dim: "#09808A",
  co2: "#E2F050",
  co2Dim: "#81892E",
  nibp: "#FFFFFF",
  nibpDim: "#919191",
  heart: "#D00018",
  marker: "#FFFFFF",
  alarmOffCross: "#FF1020",
  alarmHighFill: "#D2000D",
  alarmMediumFill: "#DDEB51",
  alarmTechLowFill: "#52A2FF",
  alarmText: "#000000",
  alarmSymbolFill: "#E8001A",
  alarmSymbolGlyph: "#FFFFFF",
  batteryOutline: "#FFFFFF",
  batteryFill: "#35C64D",
  therapyBg: "#AEE4FD",
  therapyEdge: "#2448C8",
  therapyText: "#000000",
  therapyLabel: "#0F3471",
  energy: "#E17C40",
  energyCharged: "#DC505A",
  chargeBar: "#F08C3C",
  chargeTrack: "#282830",
  pacerFocusFill: "#DD0018",
  pacerFocusEdge: "#F0C8D0",
  pacerFocusText: "#FFFFFF",
  softKeyFill: "#00B3FA",
  softKeyText: "#03348A",
  softKeySyncFill: "#DCF4E5",
  softKeySyncText: "#1E2E3A",
  softKeySelectedFill: "#004994",
  softKeySelectedText: "#FFFFFF",
  softKeySelectedEdge: "#FFFFFF",
  menuFrame: "#003B9B",
  menuTitleFill: "#003B9B",
  menuTitleText: "#FFFFFF",
  menuBody: "#93D2F9",
  menuItemEdge: "#3F6A94",
  menuText: "#000000",
  menuDisabledText: "#6E8DA6",
  menuFocusFill: "#003FCE",
  menuFocusText: "#FFFFFF",
  menuFocusEdge: "#00205E",
  menuEditFill: "#FFFFFF",
  menuEditText: "#000000",
  menuRule: "#79C1ED",
  listFill: "#FFFFFF",
  listText: "#000000",
};

/** The high-contrast palette: the "High contrast" column of 02 (D3-SCR-087). */
const HIGH_CONTRAST: PaletteColours = {
  background: "#FFFFFF",
  separator: "#404040",
  text: "#000000",
  focus: "#000000",
  focusInner: "#FFFFFF",
  focusEditFill: "#000000",
  focusEditText: "#FFFFFF",
  ecg: "#000000",
  ecgDim: "#000000",
  spo2: "#000000",
  spo2Dim: "#000000",
  co2: "#000000",
  co2Dim: "#000000",
  nibp: "#000000",
  nibpDim: "#000000",
  heart: "#000000",
  marker: "#000000",
  alarmOffCross: "#000000",
  alarmHighFill: "#D2000D",
  alarmMediumFill: "#DDEB51",
  alarmTechLowFill: "#52A2FF",
  alarmText: "#000000",
  alarmSymbolFill: "#E8001A",
  alarmSymbolGlyph: "#FFFFFF",
  batteryOutline: "#000000",
  batteryFill: "#000000",
  therapyBg: "#FFFFFF",
  therapyEdge: "#000000",
  therapyText: "#000000",
  therapyLabel: "#000000",
  energy: "#000000",
  energyCharged: "#000000",
  chargeBar: "#000000",
  chargeTrack: "#FFFFFF",
  pacerFocusFill: "#000000",
  pacerFocusEdge: "#FFFFFF",
  pacerFocusText: "#FFFFFF",
  softKeyFill: "#000000",
  softKeyText: "#FFFFFF",
  softKeySyncFill: "#000000",
  softKeySyncText: "#FFFFFF",
  softKeySelectedFill: "#000000",
  softKeySelectedText: "#FFFFFF",
  softKeySelectedEdge: "#000000",
  menuFrame: "#003B9B",
  menuTitleFill: "#003B9B",
  menuTitleText: "#FFFFFF",
  menuBody: "#93D2F9",
  menuItemEdge: "#3F6A94",
  menuText: "#000000",
  menuDisabledText: "#6E8DA6",
  menuFocusFill: "#003FCE",
  menuFocusText: "#FFFFFF",
  menuFocusEdge: "#00205E",
  menuEditFill: "#FFFFFF",
  menuEditText: "#000000",
  menuRule: "#79C1ED",
  listFill: "#FFFFFF",
  listText: "#000000",
};

/**
 * The colours of the therapy window that 02 has no token for (OQ-2445): the contact impedance box
 * and its circles, the `SYNC` box, the pads tile and the grey of the notice and delivered lines.
 * They are not part of the 59 tokens of 02; the impedance circles and value keep their full-colour
 * values in high contrast (D3-SCR-087).
 */
export interface TherapyColours {
  /** The dark rounded box of the contact impedance indicator (07 D3-MAN-050). */
  readonly impedanceBox: string;
  readonly impedanceGreen: string;
  readonly impedanceAmber: string;
  readonly impedanceRed: string;
  /** The circles that are not lit, and `---` with the cable unplugged. */
  readonly impedanceWhite: string;
  /** The `SYNC` box in its lit phase (08 D3-SYN-005). */
  readonly syncBox: string;
  /** The orange pads tile below `Manual` while charged (07 D3-MAN-034). */
  readonly padsTile: string;
  /** The white bolt and ring of the pads tile. */
  readonly padsGlyph: string;
  /** The small notice and delivered lines (07 D3-MAN-013, D3-MAN-044). */
  readonly therapyNote: string;
}

/** The therapy colours in full colour: the values of 07 and 08, and one dark grey for the notice lines. */
const THERAPY_FULL_COLOUR: TherapyColours = {
  impedanceBox: "#0E3150",
  impedanceGreen: "#5AC846",
  impedanceAmber: "#FABE28",
  impedanceRed: "#E61E1E",
  impedanceWhite: "#FFFFFF",
  syncBox: "#78E63C",
  padsTile: "#F0823C",
  padsGlyph: "#FFFFFF",
  therapyNote: "#3F4A55",
};

/** The therapy colours in high contrast: the impedance indicator keeps its colours, the `SYNC` box is a light grey so that its black text stays readable on the white window, the pads tile is black and the note is black. */
const THERAPY_HIGH_CONTRAST: TherapyColours = {
  ...THERAPY_FULL_COLOUR,
  syncBox: "#BFBFBF",
  padsTile: "#000000",
  therapyNote: "#000000",
};

/** The two palettes of the main screen (D3-SCR-084 keeps the switch-on and switch-off screens out of them). */
export interface Palettes {
  readonly fullColour: PaletteColours;
  readonly highContrast: PaletteColours;
}

/** The splash (D3-PWR-011): white, a mid-grey wordmark and a slate-blue band; the same in both palettes (D3-SCR-084). */
export interface SplashColours {
  readonly background: string;
  readonly wordmark: string;
  readonly band: string;
}

/** The switch-off countdown and the closing screen (D3-PWR-020, D3-PWR-023): black with white text. */
export interface ShutdownColours {
  readonly background: string;
  readonly text: string;
}

/** The colours of the screen. */
export interface ScreenColours {
  /** The therapy colours of 07 and 08 that the palette table of 02 has no token for, per palette. */
  readonly therapy: Readonly<Record<"fullColour" | "highContrast", TherapyColours>>;
  /** The screen while it shows nothing: black (D3-CTL-006). */
  readonly dark: string;
  /** The 1 px white line below the footer rule of a menu panel (D3-SCR-070); the same in both palettes. */
  readonly menuWhiteLine: string;
  readonly palettes: Palettes;
  readonly splash: SplashColours;
  readonly shutdown: ShutdownColours;
}

/** The palette and fixed colours of the screen. */
export const SCREEN_THEME: ScreenColours = {
  therapy: { fullColour: THERAPY_FULL_COLOUR, highContrast: THERAPY_HIGH_CONTRAST },
  dark: "#000000",
  menuWhiteLine: "#FFFFFF",
  palettes: {
    fullColour: FULL_COLOUR,
    highContrast: HIGH_CONTRAST,
  },
  splash: { background: "#FFFFFF", wordmark: "#7A7F86", band: "#3A5A8C" },
  shutdown: { background: "#000000", text: "#FFFFFF" },
};

/** The colours of the lit parts of the front face (D3-CTL-070 to D3-CTL-075); the same in both palettes (D3-CTL-007). */
export interface FrontColours {
  /** The lit colours of the status window (D3-CTL-072). */
  readonly green: string;
  readonly amber: string;
  readonly red: string;
  /** The colours the alarm lamp lens is tinted with (OQ-2401: the alarm fills of 02) and the opacity of the tint (D3-CTL-070). */
  readonly lampRed: string;
  readonly lampYellow: string;
  readonly lampTintOpacity: number;
  /** The key caps and the key-row symbols (D3-CTL-074, D3-CTL-075). */
  readonly keyCap: string;
  readonly keySymbolBacklit: string;
  readonly keySymbolUnlit: string;
  readonly alarmPauseLit: string;
  /** The Alarm Pause cap and its rim while the key is not lit (D3-CTL-074); the rim stays when it is lit. */
  readonly alarmPauseCap: string;
  readonly alarmPauseRim: string;
  /** The Shock key in its art colours and in a lit phase of its flashing (D3-CTL-073, OQ-2404). */
  readonly shockCap: string;
  readonly shockEdge: string;
  readonly shockSymbol: string;
  readonly shockLitCap: string;
  readonly shockLitRing: string;
  /** The mode knob cap, its bar and its dot (D3-CTL-006). */
  readonly knobCap: string;
  readonly knobCapEdge: string;
  readonly knobBar: string;
  readonly knobDot: string;
}

/** The colours of the front face. */
export const FRONT_THEME: FrontColours = {
  green: "#3CD25A",
  amber: "#F0A020",
  red: "#E0201C",
  lampRed: "#D2000D",
  lampYellow: "#DDEB51",
  lampTintOpacity: 0.7,
  keyCap: "#99B4C6",
  keySymbolBacklit: "#FFFFFF",
  keySymbolUnlit: "#5A6670",
  alarmPauseLit: "#F0607A",
  alarmPauseCap: "#BCC5CA",
  alarmPauseRim: "#D9BBA6",
  shockCap: "#EE6C1B",
  shockEdge: "#C45812",
  shockSymbol: "#000000",
  shockLitCap: "#FF9A4D",
  shockLitRing: "#FFB070",
  knobCap: "#6F95A8",
  knobCapEdge: "#557A8C",
  knobBar: "#9DBFCC",
  knobDot: "#F28C28",
};
