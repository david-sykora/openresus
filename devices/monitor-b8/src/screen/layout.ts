import type { StageSize } from "@openresus/device-sdk/stage";

import type { JSX } from "solid-js";

/**
 * The logical size of the screen, in screen px (B8-SCR-001): the native resolution of the 19-inch
 * panel. The sub-stage scales it into `display_area` with one scale and no letterbox, because the
 * 5:4 surface has the aspect of the glass (B8-SCR-003).
 */
export const SCREEN_SURFACE: StageSize = { width: 1280, height: 1024 };

/** A box on the screen in logical px. */
export interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A box of a size, centred on the screen.
 *
 * @param width - Width in px.
 * @param height - Height in px.
 * @param centreY - The vertical centre; the middle of the screen when omitted.
 * @returns The box.
 */
function centred(width: number, height: number, centreY = SCREEN_SURFACE.height / 2): ScreenBox {
  return {
    left: (SCREEN_SURFACE.width - width) / 2,
    top: centreY - height / 2,
    width,
    height,
  };
}

/** The wordmark of the welcome screen is centred on the screen, at 50 % of its height (B8-PWR-011, OQ-1105). */
const WORDMARK_CENTRE_Y = 512;

/** The wordmark of the welcome screen: sizes and positions are working defaults (OQ-1105). */
export const WELCOME_WORDMARK: ScreenBox = centred(640, 120, WORDMARK_CENTRE_Y);

/** The font size of the wordmark (cap height 50 = 0.714 em) and of the line under it, in px; the line is smaller (B8-PWR-011, OQ-1105). */
export const WELCOME_WORDMARK_FONT_PX = 70;
export const WELCOME_SUBTITLE_FONT_PX = 40;

/** The line `Critical Care` under the wordmark, smaller (B8-PWR-011, OQ-1105). */
export const WELCOME_SUBTITLE: ScreenBox = centred(640, 56, WORDMARK_CENTRE_Y + 88);

/** The progress bar: 480 x 8 px, centred under the texts (B8-PWR-012). */
export const WELCOME_BAR: ScreenBox = centred(480, 8, WORDMARK_CENTRE_Y + 170);

/** The outline of the progress bar is 1 px wide, inside the 480 x 8 px (B8-PWR-012, OQ-1105). */
export const WELCOME_BAR_OUTLINE_PX = 1;

/** The `Powering Down` window: 480 x 140 px, centred on the screen (B8-PWR-021). */
export const POWERING_DOWN_WINDOW: ScreenBox = centred(480, 140);

/** The title bar of the window: the height and the line of a menu panel (B8-SCR-068). */
export const WINDOW_TITLE_BAR_HEIGHT = 36;

/** The line under the title bar (B8-SCR-068). */
export const WINDOW_TITLE_LINE_HEIGHT = 2;

/** The title is left-aligned at x 20 (B8-SCR-068). */
export const WINDOW_TITLE_LEFT = 20;

/**
 * A box from the first and last pixel of its rows and columns, both ends inclusive: the way 02
 * writes `x a..b, y c..d`.
 *
 * @param x0 - First column.
 * @param y0 - First row.
 * @param x1 - Last column.
 * @param y1 - Last row.
 * @returns The box.
 */
export function boxOf(x0: number, y0: number, x1: number, y1: number): ScreenBox {
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** The outline of an information box, and the thickness of a separator line: 2 px (B8-SCR-009, B8-SCR-021). */
export const OUTLINE_PX = 2;

/** The focus outline: 3 px on the outer edge of the focused element (B8-SCR-079). */
export const FOCUS_OUTLINE_PX = 3;

/** The top strip, y 0..106 (B8-SCR-007). */
export const TOP_STRIP: ScreenBox = boxOf(0, 0, 1279, 106);

/** The alarm area, x 0..958, y 0..106 (B8-SCR-007, B8-SCR-014). */
export const ALARM_AREA: ScreenBox = boxOf(0, 0, 958, 106);

/** The information area, x 960..1279, y 0..106 (B8-SCR-007). */
export const INFORMATION_AREA: ScreenBox = boxOf(960, 0, 1279, 106);

/** The waveform area with no panel open, x 0..958, y 108..745 (B8-SCR-007). */
export const WAVEFORM_AREA: ScreenBox = boxOf(0, 108, 958, 745);

/** The left edge of the waveform area while a menu panel is open: x 642..958 (B8-SCR-033, B8-SCR-052). */
export const WAVEFORM_AREA_LEFT_WITH_PANEL = 642;

/** The upper parameter windows, x 961..1277, y 108..745 (B8-SCR-007). */
export const UPPER_WINDOWS_AREA: ScreenBox = boxOf(961, 108, 1277, 745);

/** The lower row, y 747..955 across the full width (B8-SCR-007). */
export const LOWER_ROW: ScreenBox = boxOf(0, 747, 1279, 955);

/** The menu bar, y 958..1019 (B8-SCR-007). */
export const MENU_BAR: ScreenBox = boxOf(0, 958, 1279, 1019);

/** The right column is divided into units of 105.6 px (B8-SCR-008). */
export const COLUMN_UNIT_PX = 105.6;

/** The borders of the right column (B8-SCR-008). */
export const COLUMN_BORDERS_Y: readonly number[] = [108, 214, 320, 426, 532, 638, 745];

/** The alarm-state icon slot of the alarm area, x 0..162 (B8-SCR-014). */
export const ICON_SLOT: ScreenBox = boxOf(0, 0, 162, 106);

/** The audio state icon, 40 x 40 px at x 8..47, y 8..47 (B8-SCR-019). */
export const ICON_BOX: ScreenBox = boxOf(8, 8, 47, 47);

/** The countdown `m:ss` of the paused state: left edge x 8, capitals y 56..68 (B8-SCR-019). */
export const COUNTDOWN_ORIGIN = { x: 8, capTop: 56 } as const;

/** The number of message boxes of the alarm area (B8-SCR-014). */
export const MESSAGE_BOX_COUNT = 5;

/** Width and height of a message box (B8-SCR-015). */
export const MESSAGE_BOX_SIZE = { width: 152, height: 97 } as const;

/** The pitch of the message boxes: a 3 px gap between neighbours (B8-SCR-015). */
export const MESSAGE_BOX_PITCH_PX = 155;

/** Left edge of box 1 and top of every box (B8-SCR-015). */
export const MESSAGE_BOX_ORIGIN = { x: 165, y: 8 } as const;

/** The line pitch of a message box text (B8-SCR-016). */
export const MESSAGE_LINE_PITCH_PX = 28;

/** The most lines a message box text has (B8-SCR-016). */
export const MESSAGE_MAX_LINES = 3;

/**
 * Message box n (1 to 5): 152 x 97 px at x 165 + 155 (n - 1), y 8 (B8-SCR-015).
 *
 * @param number - The box, 1 to 5, left to right.
 * @returns The box.
 */
export function messageBox(number: number): ScreenBox {
  return {
    left: MESSAGE_BOX_ORIGIN.x + MESSAGE_BOX_PITCH_PX * (number - 1),
    top: MESSAGE_BOX_ORIGIN.y,
    width: MESSAGE_BOX_SIZE.width,
    height: MESSAGE_BOX_SIZE.height,
  };
}

/** The patient box, x 961..1132, y 7..103 (B8-SCR-021). */
export const PATIENT_BOX: ScreenBox = boxOf(961, 7, 1132, 103);

/** The time box, x 1136..1276, y 7..103 (B8-SCR-021). */
export const TIME_BOX: ScreenBox = boxOf(1136, 7, 1276, 103);

/** The person icon, about 16 x 18 px at x 1110..1125, y 12..30 (B8-SCR-022). */
export const PERSON_ICON: ScreenBox = { left: 1110, top: 12, width: 16, height: 18 };

/** The four text lines of the patient box: left edge x 965 and the tops of the capitals (B8-SCR-022). */
export const PATIENT_LINES = { x: 965, capTops: [15, 37, 59, 81] } as const;

/** The time: right edge x 1270, the digits start at y 17 (B8-SCR-023). */
export const TIME_TEXT = { right: 1270, capTop: 17 } as const;

/** The upper windows from the top: HR y 108..320, SpO2 y 321..532, CO2 y 533..745 (B8-SCR-011, B8-SCR-037). */
export const HR_WINDOW: ScreenBox = boxOf(961, 108, 1277, 320);
export const SPO2_WINDOW: ScreenBox = boxOf(961, 321, 1277, 532);
export const CO2_WINDOW: ScreenBox = boxOf(961, 533, 1277, 745);

/** The four slots of the lower row, y 747..955 (B8-SCR-046). */
export const LOWER_SLOTS: readonly ScreenBox[] = [
  boxOf(4, 747, 323, 955),
  boxOf(325, 747, 642, 955),
  boxOf(644, 747, 958, 955),
  boxOf(961, 747, 1277, 955),
];

/** The factory page puts the temperature window in slot 3 and the NIBP window in slot 4 (B8-SCR-047). */
export const TEMPERATURE_WINDOW: ScreenBox = boxOf(644, 747, 958, 955);
export const NIBP_WINDOW: ScreenBox = boxOf(961, 747, 1277, 955);

/**
 * The box as an inline style: the position and size of an element of the screen.
 *
 * @param box - The box.
 * @returns The style properties.
 */
export function boxStyle(box: ScreenBox): JSX.CSSProperties {
  return {
    left: `${String(box.left)}px`,
    top: `${String(box.top)}px`,
    width: `${String(box.width)}px`,
    height: `${String(box.height)}px`,
  };
}
