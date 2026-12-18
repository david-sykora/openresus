import { describe, expect, it } from "vitest";

import { deviceLayout } from "../layout.generated.js";
import { areaWithPanel, fieldBox } from "./field-layout.js";
import {
  ALARM_AREA,
  COLUMN_BORDERS_Y,
  COLUMN_UNIT_PX,
  CO2_WINDOW,
  HR_WINDOW,
  ICON_SLOT,
  INFORMATION_AREA,
  LOWER_ROW,
  LOWER_SLOTS,
  MENU_BAR,
  MESSAGE_BOX_COUNT,
  NIBP_WINDOW,
  OUTLINE_PX,
  PATIENT_BOX,
  SCREEN_SURFACE,
  SPO2_WINDOW,
  TEMPERATURE_WINDOW,
  TIME_BOX,
  TOP_STRIP,
  UPPER_WINDOWS_AREA,
  WAVEFORM_AREA,
  boxOf,
  messageBox,
} from "./layout.js";
import { SCREEN_THEME } from "./theme.js";

import type { ScreenBox } from "./layout.js";

/** The first and last pixel column and row of a box, both inclusive, the way 02 writes `x a..b, y c..d`. */
function extent(box: ScreenBox): readonly [number, number, number, number] {
  return [box.left, box.top, box.left + box.width - 1, box.top + box.height - 1];
}

describe("MonitorB8 screen geometry", () => {
  it("B8-SCR-001 the screen is a 1280 x 1024 logical surface", () => {
    expect(SCREEN_SURFACE).toEqual({ width: 1280, height: 1024 });
  });

  it("B8-SCR-003 the 5:4 surface has the aspect of the glass, so one uniform scale fills it with no letterbox", () => {
    const glass = deviceLayout.elements.display_area;
    expect(SCREEN_SURFACE.width / SCREEN_SURFACE.height).toBeCloseTo(glass.width / glass.height, 2);
  });

  it("B8-SCR-004 every layout value is a number of logical px: no unit, percentage or viewport size", () => {
    const boxes = [TOP_STRIP, ALARM_AREA, INFORMATION_AREA, WAVEFORM_AREA, UPPER_WINDOWS_AREA];
    for (const box of [...boxes, ...LOWER_SLOTS, HR_WINDOW, PATIENT_BOX, TIME_BOX]) {
      expect(Object.values(box).every((value) => Number.isInteger(value))).toBe(true);
    }
  });

  it("B8-SCR-006 B8-SCR-007 the regions: the top strip y 0..106, the alarm area x 0..958, the information area x 960..1279, the waveform area x 0..958 and y 108..745, the upper windows x 961..1277, the lower row y 747..955, the menu bar y 958..1019", () => {
    expect(extent(TOP_STRIP)).toEqual([0, 0, 1279, 106]);
    expect(extent(ALARM_AREA)).toEqual([0, 0, 958, 106]);
    expect(extent(INFORMATION_AREA)).toEqual([960, 0, 1279, 106]);
    expect(extent(WAVEFORM_AREA)).toEqual([0, 108, 958, 745]);
    expect(extent(UPPER_WINDOWS_AREA)).toEqual([961, 108, 1277, 745]);
    expect(extent(LOWER_ROW)).toEqual([0, 747, 1279, 955]);
    expect(extent(MENU_BAR)).toEqual([0, 958, 1279, 1019]);
  });

  it("B8-SCR-006 the regions top to bottom do not overlap: strip, middle band, lower row, menu bar", () => {
    expect(TOP_STRIP.top + TOP_STRIP.height).toBeLessThan(WAVEFORM_AREA.top);
    expect(WAVEFORM_AREA.top + WAVEFORM_AREA.height).toBeLessThan(LOWER_ROW.top);
    expect(LOWER_ROW.top + LOWER_ROW.height).toBeLessThan(MENU_BAR.top);
    expect(MENU_BAR.top + MENU_BAR.height).toBeLessThanOrEqual(SCREEN_SURFACE.height);
  });

  it("B8-SCR-008 the right column has units of 105.6 px and the borders y 108, 214, 320, 426, 532, 638, 745", () => {
    expect(COLUMN_UNIT_PX).toBe(105.6);
    expect(COLUMN_BORDERS_Y).toEqual([108, 214, 320, 426, 532, 638, 745]);
  });

  it("B8-SCR-009 the outline of a window is 2 px in windowFrame and the waveform area has none", () => {
    expect(OUTLINE_PX).toBe(2);
    expect(SCREEN_THEME.windowFrame).toBe("#4A62A8");
  });

  it("B8-SCR-010 the background of every region is black", () => {
    expect(SCREEN_THEME.background).toBe("#000000");
  });

  it("B8-SCR-011 B8-SCR-037 the factory page: HR y 108..320, SpO2 y 321..532 and CO2 y 533..745 as upper windows x 961..1277, then temperature in slot 3 and NIBP in slot 4", () => {
    expect(extent(HR_WINDOW)).toEqual([961, 108, 1277, 320]);
    expect(extent(SPO2_WINDOW)).toEqual([961, 321, 1277, 532]);
    expect(extent(CO2_WINDOW)).toEqual([961, 533, 1277, 745]);
    expect(TEMPERATURE_WINDOW).toEqual(LOWER_SLOTS[2]);
    expect(NIBP_WINDOW).toEqual(LOWER_SLOTS[3]);
    expect(HR_WINDOW.top).toBe(COLUMN_BORDERS_Y[0]);
    expect(HR_WINDOW.top + HR_WINDOW.height - 1).toBe(COLUMN_BORDERS_Y[2]);
    expect(SPO2_WINDOW.top).toBe((COLUMN_BORDERS_Y[2] ?? 0) + 1);
    expect(CO2_WINDOW.top + CO2_WINDOW.height - 1).toBe(COLUMN_BORDERS_Y[6]);
  });

  it("B8-SCR-046 B8-SCR-047 the lower row has four slots of single height: x 4..323, 325..642, 644..958 and 961..1277 in y 747..955; the temperature and NIBP windows fill slots 3 and 4", () => {
    expect(LOWER_SLOTS.map(extent)).toEqual([
      [4, 747, 323, 955],
      [325, 747, 642, 955],
      [644, 747, 958, 955],
      [961, 747, 1277, 955],
    ]);
    expect(extent(TEMPERATURE_WINDOW)).toEqual([644, 747, 958, 955]);
    expect(extent(NIBP_WINDOW)).toEqual([961, 747, 1277, 955]);
  });

  it("B8-SCR-014 the alarm area holds the icon slot at x 0..162 and up to five boxes", () => {
    expect(extent(ICON_SLOT)).toEqual([0, 0, 162, 106]);
    expect(MESSAGE_BOX_COUNT).toBe(5);
  });

  it("B8-SCR-015 box n is 152 x 97 px at x 165 + 155 (n - 1), y 8..104, with 3 px gaps; box 5 ends at x 936", () => {
    expect([1, 2, 3, 4, 5].map((n) => messageBox(n).left)).toEqual([165, 320, 475, 630, 785]);
    expect(extent(messageBox(1))).toEqual([165, 8, 316, 104]);
    expect(extent(messageBox(5))).toEqual([785, 8, 936, 104]);
    expect(messageBox(2).left - (messageBox(1).left + messageBox(1).width)).toBe(3);
  });

  it("B8-SCR-021 the patient box is x 961..1132, y 7..103 and the time box x 1136..1276, y 7..103", () => {
    expect(extent(PATIENT_BOX)).toEqual([961, 7, 1132, 103]);
    expect(extent(TIME_BOX)).toEqual([1136, 7, 1276, 103]);
  });

  it("B8-SCR-027 the fields span the width of the waveform area, are stacked in the rows of the factory page and align with their windows: ECG 1 and ECG 2 beside HR, pleth beside SpO2, CO2 beside CO2", () => {
    const area = areaWithPanel(false);
    const boxes = Object.fromEntries(
      (["ecg1", "ecg2", "pleth", "co2"] as const).map((id) => [id, fieldBox(id, area)]),
    );
    expect(Object.values(boxes).map(extent)).toEqual([
      [0, 108, 958, 213],
      [0, 214, 958, 320],
      [0, 321, 958, 532],
      [0, 533, 958, 745],
    ]);
    expect(boxes["ecg1"]?.top).toBe(HR_WINDOW.top);
    expect((boxes["ecg2"]?.top ?? 0) + (boxes["ecg2"]?.height ?? 0) - 1).toBe(extent(HR_WINDOW)[3]);
    expect(extent(boxOf(0, 321, 958, 532))).toEqual(extent(boxes["pleth"] ?? HR_WINDOW));
    expect(boxes["co2"]?.top).toBe(CO2_WINDOW.top);
  });
});
