import { describe, expect, it } from "vitest";

import { monitorB8Menus } from "../menus/catalogue.js";
import { centredCapTops } from "./label-lines.js";
import {
  BUTTON_LABEL_PITCH_PX,
  CHEVRON,
  CHEVRON_LABEL_SHIFT_PX,
  CONTROL_WIDTH,
  FIELD_LABEL_PITCH_PX,
  GROUP_OUTLINE_PX,
  LIST_ARROW_BOX_WIDTH,
  LIST_VALUE_GAP_PX,
  PANEL_BOX,
  SCROLL_ARROW_HEIGHT,
  SCROLL_BAR_WIDTH,
  SCROLL_GRIPS,
  SECOND_TAB_ROW_SHIFT,
  TAB_ROW_ONE,
  TAB_ROW_TWO,
  TAB_SEPARATOR,
  buttonLabelWidth,
  groupBox,
  controlBox,
  groupTabWidth,
  listBox,
  listValueWidth,
  rowTop,
  tabBox,
} from "./panel-layout.js";

describe("MonitorB8 panel layout: labels", () => {
  it("B8-SCR-072 the lines of a field label are 28 px apart and the block is centred on a 58 px control: capitals at +9 and +37, a single line at +23", () => {
    expect(FIELD_LABEL_PITCH_PX).toBe(28);
    expect(centredCapTops(2, 0, 58, FIELD_LABEL_PITCH_PX, "field")).toEqual([9, 37]);
    expect(centredCapTops(1, 0, 58, FIELD_LABEL_PITCH_PX, "field")).toEqual([23]);
    expect(centredCapTops(2, 300, 58, FIELD_LABEL_PITCH_PX, "field")).toEqual([309, 337]);
  });

  it("B8-SCR-073 the lines of a button label are 25 px apart and the block is centred on a 58 px button: capitals at +11 and +36, a single line at +23", () => {
    expect(BUTTON_LABEL_PITCH_PX).toBe(25);
    expect(centredCapTops(2, 0, 58, BUTTON_LABEL_PITCH_PX, "button")).toEqual([11, 36]);
    expect(centredCapTops(1, 0, 58, BUTTON_LABEL_PITCH_PX, "button")).toEqual([23]);
  });

  it("B8-SCR-073 the chevron is 7 x 12 px with its right edge 8 px from the right edge of the button, and the label of a button with a chevron is centred on left + 70", () => {
    expect(CHEVRON).toEqual({ width: 7, height: 12, rightInset: 8 });
    expect(CONTROL_WIDTH / 2 - CHEVRON_LABEL_SHIFT_PX).toBe(70);
    expect(CONTROL_WIDTH - 18).toBe(2 * 70);
  });

  it("B8-SCR-073 OQ-1373 the value of a drop-down list may be 112 px wide in a 158 px field: from +8 to the triangle 20 px from the right edge, less a gap of 6 px", () => {
    expect(listValueWidth(158)).toBe(158 - 20 - 12 - 8 - 6);
    expect(listValueWidth(158)).toBe(112);
    expect(LIST_VALUE_GAP_PX).toBe(6);
    expect(listValueWidth(110)).toBe(64);
  });

  it("B8-SCR-073 a label may be 128 px wide in a button with a chevron and 142 px without one, the button minus the margin at both sides", () => {
    expect(buttonLabelWidth(CONTROL_WIDTH, true)).toBe(
      CONTROL_WIDTH - 2 * (CHEVRON.rightInset + CHEVRON.width),
    );
    expect(buttonLabelWidth(CONTROL_WIDTH, true)).toBe(128);
    expect(buttonLabelWidth(CONTROL_WIDTH, false)).toBe(142);
    expect(buttonLabelWidth(100, false)).toBe(84);
  });
});

describe("MonitorB8 panel layout: tabs and rows", () => {
  it("B8-SCR-070 the tabs of the inset group are 151 px wide for one or two tabs and 121 px for three or more, side by side from x 20 in y 222..280 (OQ-1372)", () => {
    const boxes = (count: number): readonly (readonly number[])[] =>
      Array.from({ length: count }, (_unused, index) => {
        const box = tabBox(TAB_ROW_TWO, count, index);
        return [box.left, box.top, box.width, box.height];
      });
    expect(boxes(1)).toEqual([[20, 222, 151, 59]]);
    expect(boxes(2)).toEqual([
      [20, 222, 151, 59],
      [171, 222, 151, 59],
    ]);
    expect(boxes(3).map((box) => box[2])).toEqual([121, 121, 121]);
    expect(boxes(4)).toEqual([
      [20, 222, 121, 59],
      [141, 222, 121, 59],
      [262, 222, 121, 59],
      [383, 222, 121, 59],
    ]);
    expect([1, 2, 3, 4].map(groupTabWidth)).toEqual([151, 151, 121, 121]);
  });

  it("B8-SCR-070 the group box is as wide as its tabs, 1 px outlined and has no line under it; the first row is unchanged", () => {
    expect(groupBox(TAB_ROW_TWO, 4)).toEqual({ left: 20, top: 222, width: 484, height: 59 });
    expect(groupBox(TAB_ROW_TWO, 3)).toEqual({ left: 20, top: 222, width: 363, height: 59 });
    expect(groupBox(TAB_ROW_TWO, 2)).toEqual({ left: 20, top: 222, width: 302, height: 59 });
    expect(GROUP_OUTLINE_PX).toBe(1);
    expect(TAB_ROW_TWO.lineTop).toBeUndefined();
    expect(TAB_ROW_TWO.group).toBe(true);
    expect(TAB_ROW_ONE).toEqual({ top: 147, height: 55, lineTop: 202, group: false });
    expect([1, 2, 3, 4].map((index) => tabBox(TAB_ROW_ONE, 4, index - 1).left)).toEqual([
      6, 164, 322, 480,
    ]);
    expect(tabBox(TAB_ROW_ONE, 4, 3)).toEqual({ left: 480, top: 147, width: 158, height: 55 });
  });

  it("B8-SCR-069 a tab separator is 1 px wide and 35 px high, so that it stands at y 157..191 in the first row and y 234..268 in the group", () => {
    expect(TAB_SEPARATOR).toEqual({ width: 1, height: 35 });
    const top = (row: typeof TAB_ROW_ONE): number =>
      row.top + Math.round((row.height - TAB_SEPARATOR.height) / 2);
    expect([top(TAB_ROW_ONE), top(TAB_ROW_ONE) + 34]).toEqual([157, 191]);
    expect([top(TAB_ROW_TWO), top(TAB_ROW_TWO) + 34]).toEqual([234, 268]);
  });

  it("B8-SCR-071 the content rows are 303, 381, 458, 536, 613, 691, 768 with two rows of tabs, and unchanged with one or none", () => {
    expect(SECOND_TAB_ROW_SHIFT).toBe(81);
    expect([0, 1, 2, 3, 4, 5, 6].map((row) => rowTop(row, 2))).toEqual([
      303, 381, 458, 536, 613, 691, 768,
    ]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((row) => rowTop(row, 1))).toEqual([
      222, 300, 377, 455, 532, 610, 687, 765,
    ]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((row) => rowTop(row, 0))).toEqual([
      238, 316, 393, 471, 548, 626, 703, 781,
    ]);
  });
});

describe("MonitorB8 panel layout: the open list", () => {
  it("B8-SCR-086 OQ-1374 the list Averaging of the SpO2 menu opens below its field at y 671 and its rows end at y 960, 5 px below the panel, over the menu bar", () => {
    const menu = monitorB8Menus("spo2");
    const averaging = menu?.submenus
      .flatMap((submenu) => submenu.tabs.flatMap((tab) => tab.controls))
      .find((control) => control.id === "averaging");
    expect(averaging?.kind).toBe("list");
    const field = averaging === undefined ? undefined : controlBox(averaging, 2);
    expect(field).toMatchObject({ top: 613, height: 58 });
    const list = field === undefined ? undefined : listBox(field, 5);
    expect(list).toMatchObject({ top: 671, height: 290 });
    expect((list?.top ?? 0) + (list?.height ?? 0)).toBe(PANEL_BOX.top + PANEL_BOX.height + 5);
  });

  it("B8-SCR-086 the arrow box is 45 px wide, the scroll bar 44 px and its arrow buttons 44 px high, with three 1 px grips 20 px long and 4 px apart", () => {
    expect(LIST_ARROW_BOX_WIDTH).toBe(45);
    expect(SCROLL_BAR_WIDTH).toBe(44);
    expect(SCROLL_ARROW_HEIGHT).toBe(44);
    expect(SCROLL_GRIPS).toEqual({ count: 3, length: 20, pitch: 4, thickness: 1 });
  });
});
