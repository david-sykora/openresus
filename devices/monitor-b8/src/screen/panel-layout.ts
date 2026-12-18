import { boxOf } from "./layout.js";

import type { ControlDefinition } from "../menus/menu-definition.js";
import type { PageView } from "../menus/menu-pages.js";
import type { ScreenBox } from "./layout.js";

/**
 * The geometry of the menu panel (B8-SCR-052, B8-SCR-068 to B8-SCR-076): every position is a named
 * constant of 02 (UI-03). Boxes are written as `x a..b, y c..d` with both ends inclusive.
 */

/** The panel: x 6..639, y 108..955 (B8-SCR-052). */
export const PANEL_BOX: ScreenBox = boxOf(6, 108, 639, 955);

/** The title bar, y 108..143, and the 2 px line under it at y 144..145 (B8-SCR-068). */
export const TITLE_BAR: ScreenBox = boxOf(6, 108, 639, 143);
export const TITLE_LINE: ScreenBox = boxOf(6, 144, 639, 145);

/** The title starts at x 20 (B8-SCR-068). */
export const TITLE_LEFT = 20;

/** A row of tabs: its first row, its height, the first row of the line under it and whether it is the inset group. */
export interface TabRowBox {
  readonly top: number;
  readonly height: number;
  /** The first row of the 2 px line under the row; `undefined` for the inset group, which has no line (B8-SCR-070). */
  readonly lineTop: number | undefined;
  /** Whether the row is the inset group of the second row: tabs from x 20 inside a 1 px outline (B8-SCR-070). */
  readonly group: boolean;
}

/** The first row of tabs, y 147..201, its line at y 202..203 (B8-SCR-069). */
export const TAB_ROW_ONE: TabRowBox = { top: 147, height: 55, lineTop: 202, group: false };

/** The second row of tabs, the inset group y 222..280 without a line (B8-SCR-070). */
export const TAB_ROW_TWO: TabRowBox = { top: 222, height: 59, lineTop: undefined, group: true };

/** The inset group of the second row starts at x 20 (B8-SCR-070). */
export const SECOND_ROW_LEFT = 20;

/** The width of a tab of the second row: 151 px for one or two tabs, 121 px for three or more (B8-SCR-070, OQ-1372). */
export const SECOND_ROW_TAB_WIDTH_FEW = 151;
export const SECOND_ROW_TAB_WIDTH_MANY = 121;

/** The most tabs that still have the wider tab of the second row (B8-SCR-070, OQ-1372). */
export const SECOND_ROW_FEW_TABS = 2;

/** The outline of the inset group of the second row, 1 px in `panelLine` (B8-SCR-070). */
export const GROUP_OUTLINE_PX = 1;

/** The separator between two unselected tabs: 1 px wide, 35 px high, centred in the row (B8-SCR-069). */
export const TAB_SEPARATOR = { width: 1, height: 35 } as const;

/** The height of the line under a row of tabs (B8-SCR-069). */
export const TAB_LINE_HEIGHT = 2;

/** The width of a tab and the left edge of the first one (B8-SCR-069). */
export const TAB_WIDTH = 158;
export const TAB_ROW_LEFT = 6;

/** The width of the row of tabs, x 6..639 (B8-SCR-052). */
export const TAB_ROW_WIDTH = 634;

/** A tab label keeps 4 px from either edge of its tab; a longer text wraps into a second line (B8-SCR-069, OQ-1430). */
export const TAB_LABEL_MARGIN_PX = 4;

/** A control is 158 x 58 px; the selection key is 137 px high (B8-SCR-071). */
export const CONTROL_WIDTH = 158;
export const CONTROL_HEIGHT = 58;
export const SELECTION_HEIGHT = 137;

/** The row tops with a row of tabs: y 222 + 77.5 r, rounded (B8-SCR-071). */
export const ROW_TOP_WITH_TABS = 222;

/** The row tops without tabs: y 238 + 77.5 r, rounded (B8-SCR-071). */
export const ROW_TOP_WITHOUT_TABS = 238;

/** The pitch of the rows (B8-SCR-071). */
export const ROW_PITCH = 77.5;

/** A second row of tabs puts the content 81 px lower, so that row 0 is at y 303 (B8-SCR-071). */
export const SECOND_TAB_ROW_SHIFT = 81;

/** The footer line y 872..873, the help area x 20..450, y 880..950 and the exit key x 467..624, y 885..945 (B8-SCR-076). */
export const FOOTER_LINE: ScreenBox = boxOf(6, 872, 639, 873);
export const HELP_AREA: ScreenBox = boxOf(20, 880, 450, 950);
export const EXIT_KEY: ScreenBox = boxOf(467, 885, 624, 945);

/** The distance of a field label from its control, 6 px (B8-SCR-072). */
export const LABEL_GAP_PX = 6;

/** The pitch of the lines of a two-line field label: 28 px, the block centred on the control (B8-SCR-072). */
export const FIELD_LABEL_PITCH_PX = 28;

/** The pitch of the lines of a two-line button, selection key, check-box or radio label and exit key: 25 px (B8-SCR-073). */
export const BUTTON_LABEL_PITCH_PX = 25;

/** The chevron `>` of a button: 7 x 12 px, its right edge 8 px from the right edge of the button (B8-SCR-073). */
export const CHEVRON = { width: 7, height: 12, rightInset: 8 } as const;

/** The label of a button with a chevron stands this far left of the middle of the button: its centre is `left + (width - 18) / 2` (B8-SCR-073). */
export const CHEVRON_LABEL_SHIFT_PX = 9;

/** The triangle of a drop-down list: 12 x 7 px, its right edge 20 px from the right edge of the field (B8-SCR-073, OQ-1431). */
export const LIST_TRIANGLE = { width: 12, height: 7, rightInset: 20 } as const;

/** The triangle of the next-page key: a right-pointing triangle 12 px wide and 14 px high, centred in its key (B8-ALM-166, OQ-1479). */
export const NEXT_PAGE_TRIANGLE = { width: 12, height: 14 } as const;

/** The arrow box of an open field, from the triangle to the right edge (B8-SCR-086). */
export const LIST_ARROW_BOX_WIDTH = 45;

/** The value of a list stands 8 px from the left edge of the field (B8-SCR-073). */
export const LIST_VALUE_LEFT = 8;

/** A value of a list keeps this far from the triangle; a wider one breaks into two lines (B8-SCR-073, OQ-1373). */
export const LIST_VALUE_GAP_PX = 6;

/** The values of an open list stand 12 px from its left edge (B8-SCR-086). */
export const LIST_ROW_TEXT_LEFT = 12;

/** The rows of an open list are 58 px high (B8-SCR-086). */
export const LIST_ROW_HEIGHT = 58;

/** The scroll bar of a list with more than five rows is 44 px wide (B8-SCR-086). */
export const SCROLL_BAR_WIDTH = 44;

/** The up and down arrow buttons of the scroll bar are as high as it is wide (B8-SCR-086). */
export const SCROLL_ARROW_HEIGHT = 44;

/** The three grips of the scroll thumb: 1 px lines 20 px long and 4 px apart, centred in the thumb (B8-SCR-086, OQ-1431). */
export const SCROLL_GRIPS = { count: 3, length: 20, pitch: 4, thickness: 1 } as const;

/** The triangles of a spinner: 12 x 7 px, 14 px from the sides (B8-SCR-073, OQ-1431). */
export const SPINNER_TRIANGLE = { width: 12, height: 7, inset: 14 } as const;

/** The square of a check box and the diameter of a radio button, 14 px, at +8 (B8-SCR-073). */
export const MARK_SIZE = 14;
export const MARK_LEFT = 8;

/** The label of a check box or radio button starts 8 px right of the mark (OQ-1431). */
export const MARK_LABEL_GAP = 8;

/** The line of a selection key, 2 px white at 70 px from its top, inset 15 px from both sides (B8-SCR-073). */
export const SELECTION_LINE = { top: 70, height: 2, inset: 15 } as const;

/**
 * The white person icon left of `Admit/ Discharge`: 21 x 24 px, its left edge 37 px left of the
 * button (x 335..355 for the column x 372 of B8-OPT-021), centred on the button's height
 * (B8-SCR-072, OQ-1431).
 */
export const PERSON_ICON = { offset: 37, width: 21, height: 24 } as const;

/**
 * The icons of the NIBP menu (B8-NBP-070, OQ-1451): the cuff, 33 x 22 px, stands left of `Start
 * Manual NIBP` 67 px from the button and centred on its height; the stopwatch, 20 x 24 px, stands
 * left of the label `NIBP`/`Auto`, 80 px left of the key and 19 px below its top.
 */
export const CUFF_ICON = { offset: 67, width: 33, height: 22 } as const;
export const STOPWATCH_ICON = { left: 80, top: 19, width: 20, height: 24 } as const;

/** The pale asterisk of `Cuff Size`: a 5 x 7 px superscript 3 px after the label line, its top at the cap top of that line (B8-NBP-070, OQ-1451). */
export const ASTERISK_ICON = { width: 5, height: 7, gap: 3 } as const;

/**
 * The progress bar inside the NIBP Auto key while NIBP Auto is on (B8-NBP-012, OQ-1451): 19 px high
 * with a 2 px outline, 26 px from each side and 14 px above the bottom edge of the key; the state
 * `ON` is centred above it.
 */
export const SELECTION_BAR = {
  height: 19,
  outline: 2,
  inset: 26,
  bottomInset: 14,
  gap: 6,
} as const;

/** A symbol right of a field stands this many px from its right edge (B8-ECG-051, OQ-1435). */
export const FIELD_SYMBOL_GAP_PX = 10;

/** The disabled outline, 1 px (B8-SCR-075). */
export const DISABLED_OUTLINE_PX = 1;

/**
 * The width of a tab of the inset group of the second row (B8-SCR-070, OQ-1372).
 *
 * @param count - The number of tabs of the group.
 * @returns 151 px for one or two tabs, 121 px for three or more.
 */
export function groupTabWidth(count: number): number {
  return count <= SECOND_ROW_FEW_TABS ? SECOND_ROW_TAB_WIDTH_FEW : SECOND_ROW_TAB_WIDTH_MANY;
}

/**
 * The tab boxes of a row: 158 px wide from x 6; a row of more than four tabs shares the 634 px of
 * the panel equally (OQ-1430); the tabs of the inset group are 151 or 121 px wide from x 20
 * (B8-SCR-070).
 *
 * @param row - The row.
 * @param count - The number of tabs.
 * @param index - The tab, from 0.
 * @returns The box.
 */
export function tabBox(row: TabRowBox, count: number, index: number): ScreenBox {
  if (row.group) {
    const width = groupTabWidth(count);
    return { left: SECOND_ROW_LEFT + width * index, top: row.top, width, height: row.height };
  }
  if (count * TAB_WIDTH <= TAB_ROW_WIDTH) {
    return {
      left: TAB_ROW_LEFT + TAB_WIDTH * index,
      top: row.top,
      width: TAB_WIDTH,
      height: row.height,
    };
  }
  const left = TAB_ROW_LEFT + Math.round((TAB_ROW_WIDTH * index) / count);
  const right = TAB_ROW_LEFT + Math.round((TAB_ROW_WIDTH * (index + 1)) / count);
  return { left, top: row.top, width: right - left, height: row.height };
}

/**
 * The box of the inset group of the second row: the boxes of its tabs side by side (B8-SCR-070).
 *
 * @param row - The row; it must be the inset group.
 * @param count - The number of tabs.
 * @returns The box x 20, y 222..280 and `count` tab widths wide.
 */
export function groupBox(row: TabRowBox, count: number): ScreenBox {
  return {
    left: SECOND_ROW_LEFT,
    top: row.top,
    width: groupTabWidth(count) * count,
    height: row.height,
  };
}

/**
 * The width the value of a drop-down list may take: from +8 to the triangle less a gap of 6 px
 * (B8-SCR-073, OQ-1373).
 *
 * @param width - The width of the field.
 * @returns 112 px for a 158 px field.
 */
export function listValueWidth(width: number): number {
  return (
    width - LIST_TRIANGLE.rightInset - LIST_TRIANGLE.width - LIST_VALUE_LEFT - LIST_VALUE_GAP_PX
  );
}

/**
 * The width a button label may take: the button minus the chevron's margin (its inset and width)
 * at both sides, or minus the 8 px edge inset of the chevron when the button has none (B8-SCR-073,
 * OQ-1431).
 *
 * @param width - The width of the button.
 * @param chevron - Whether the button has a chevron.
 * @returns 128 px for a 158 px button with a chevron, 142 px without.
 */
export function buttonLabelWidth(width: number, chevron: boolean): number {
  return width - 2 * (chevron ? CHEVRON.rightInset + CHEVRON.width : CHEVRON.rightInset);
}

/**
 * The top of a row of controls.
 *
 * @param row - The row, from 0.
 * @param tabRows - The rows of tabs the page has, 0 to 2.
 * @returns The top in logical px.
 */
export function rowTop(row: number, tabRows: number): number {
  const base = tabRows === 0 ? ROW_TOP_WITHOUT_TABS : ROW_TOP_WITH_TABS;
  const shift = tabRows === 2 ? SECOND_TAB_ROW_SHIFT : 0;
  return Math.round(base + ROW_PITCH * row) + shift;
}

/**
 * The box of a control: 158 x 58 px (the selection key 137 px high) unless it has a size of its own
 * (the bars and scales of the alarm pages, the narrower fields of the `HR/PR Alarms` table).
 *
 * @param control - The control.
 * @param tabRows - The rows of tabs the page has.
 * @returns The box.
 */
export function controlBox(control: ControlDefinition, tabRows: number): ScreenBox {
  return {
    left: control.x,
    top: rowTop(control.row, tabRows),
    width: control.size?.width ?? CONTROL_WIDTH,
    height:
      control.size?.height ?? (control.kind === "selection" ? SELECTION_HEIGHT : CONTROL_HEIGHT),
  };
}

/** The row of tabs of a level: the submenu tabs are in the first row, the tabs in the first row of a menu without submenu tabs and in the second row otherwise. */
export function tabRowOf(level: "submenu" | "tab", page: PageView): TabRowBox {
  return level === "tab" && page.submenus.length > 0 ? TAB_ROW_TWO : TAB_ROW_ONE;
}

/**
 * The box of an open list: directly below the field, as wide, rows of 58 px, at most five visible
 * (B8-SCR-086).
 *
 * @param field - The box of the field.
 * @param visibleRows - The rows shown, 1 to 5.
 * @returns The box.
 */
export function listBox(field: ScreenBox, visibleRows: number): ScreenBox {
  return {
    left: field.left,
    top: field.top + field.height,
    width: field.width,
    height: visibleRows * LIST_ROW_HEIGHT,
  };
}
