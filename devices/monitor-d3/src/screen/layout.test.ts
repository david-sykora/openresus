import { describe, expect, it } from "vitest";

import { deviceLayout } from "../layout.generated.js";
import { blockFocusBoxOf, valueCentreOf } from "./block-layout.js";
import { overlayOpacityOf } from "./BrightnessOverlay.js";
import {
  ALARM_STATUS,
  ALARM_SYMBOL,
  BATTERY_AREA,
  BATTERY_BODY,
  BATTERY_TERMINAL,
  BOTTOM_ROW,
  BOTTOM_SEPARATOR_Y,
  BRIGHTNESS_BASE_OPACITY,
  BRIGHTNESS_STEP_OPACITY,
  MAIN_BOTTOM,
  MAIN_TOP,
  PACED_SYMBOL,
  PARAM_COLUMN_LEFT,
  PARAM_COLUMN_RIGHT,
  PARAM_SEPARATOR_X,
  PATIENT_INFO,
  PHYS_ALARM_AREA,
  PHYS_BOX,
  PROMPT_AREA,
  RUNTIME_AREA,
  SCREEN_FIT,
  SCREEN_SURFACE,
  SOFT_LABEL_CORNERS,
  SOFT_LABEL_LINE_PITCH,
  SOFT_LABEL_SELECTED_EDGE_PX,
  SOFT_LABEL_SLOTS,
  SPLASH_BAND_EDGE,
  SPLASH_WORDMARK,
  TECH_ALARM_AREA,
  TECH_BOX,
  TOP_ROW,
  TOP_SEPARATOR,
  WAVE_AREA_LEFT,
  WAVE_AREA_RIGHT,
  heightOf,
  splashBandEdgeY,
  splashBandPath,
  widthOf,
  boxOf,
} from "./layout.js";
import { PX_PER_MM } from "./wave-layout.js";
import {
  THERAPY_MODE_SLOT_RIGHT,
  THERAPY_PROMPT_SLOT_LEFT,
  THERAPY_PROMPT_SLOT_RIGHT,
  THERAPY_RIGHT_COLUMN_LEFT,
  PACER_MODE_SLOT_RIGHT,
  PACER_MODE_TEXT_X,
  PACER_STATUS_CENTRE_X,
  PACER_OUTPUT_SLOT_LEFT,
  PACER_OUTPUT_SLOT_RIGHT,
  PACER_RATE_SLOT_LEFT,
  PACER_RATE_SLOT_RIGHT,
  PACER_STATUS_SLOT_RIGHT,
} from "./window-layout.js";

import type { Box } from "./layout.js";

/** A box as `x a..b, y c..d`, the way 02 writes it. */
function written(box: Box): string {
  return `x ${String(box.left)}..${String(box.right)}, y ${String(box.top)}..${String(box.bottom)}`;
}

describe("MonitorD3 screen constants", () => {
  it("D3-SCR-001 the screen is a logical surface of 800 x 480 px", () => {
    expect(SCREEN_SURFACE).toEqual({ width: 800, height: 480 });
  });

  it("D3-SCR-003 SCREEN_FIT is fill: the surface is drawn into the screen element with one scale per axis and no letterbox", () => {
    expect(SCREEN_FIT).toBe("fill");
    const glass = deviceLayout.elements.screen;
    expect(glass.width / glass.height).toBeCloseTo(1.764, 3);
    expect(Math.abs(glass.width / glass.height - 1.764)).toBeLessThan(0.002);
    expect(SCREEN_SURFACE.width / SCREEN_SURFACE.height).toBeCloseTo(5 / 3, 10);
  });

  it("D3-SCR-120 device px map to stage px with the two scales of the sub-stage: 0.88644 horizontally and 0.83765 vertically, a ratio of 1.058, nothing snapped", () => {
    const glass = deviceLayout.elements.screen;
    const horizontal = glass.width / SCREEN_SURFACE.width;
    const vertical = glass.height / SCREEN_SURFACE.height;
    expect(horizontal).toBeCloseTo(0.88644, 5);
    expect(vertical).toBeCloseTo(0.83765, 5);
    expect(Math.abs(horizontal / vertical - 1.058)).toBeLessThan(0.001);
  });

  it("D3-SCR-002 pxPerMm is 800 / 152.4 = 5.25 and the speeds and the gain follow: 25 mm/s is 131.25 px/s, 50 262.5, 12.5 65.6, 6.25 32.8, 10 mm/mV is 52.5 px", () => {
    expect(Math.abs(800 / 152.4 - PX_PER_MM)).toBeLessThan(0.001);
    expect(PX_PER_MM * 25).toBe(131.25);
    expect(PX_PER_MM * 50).toBe(262.5);
    expect(PX_PER_MM * 12.5).toBeCloseTo(65.6, 1);
    expect(PX_PER_MM * 6.25).toBeCloseTo(32.8, 1);
    expect(PX_PER_MM * 10).toBe(52.5);
  });

  it("D3-SCR-007 the top row is y 0..44 across the full width and the separator is y 45..46 across the full width", () => {
    expect(written(TOP_ROW)).toBe("x 0..799, y 0..44");
    expect(written(TOP_SEPARATOR)).toBe("x 0..799, y 45..46");
    expect(heightOf(TOP_SEPARATOR)).toBe(2);
  });

  it("D3-SCR-006 the regions of the README table: patientInfo, alarmStatus, the alarm areas, battery, runtime, prompt area", () => {
    expect(written(PATIENT_INFO)).toBe("x 0..227, y 0..44");
    expect(written(ALARM_STATUS)).toBe("x 228..271, y 0..44");
    expect(written(PHYS_ALARM_AREA)).toBe("x 272..519, y 0..44");
    expect(written(TECH_ALARM_AREA)).toBe("x 520..743, y 0..44");
    expect(written(BATTERY_AREA)).toBe("x 744..799, y 0..44");
    expect(written(BOTTOM_ROW)).toBe("x 0..799, y 426..479");
    expect(written(RUNTIME_AREA)).toBe("x 0..114, y 426..479");
    expect(written(PROMPT_AREA)).toBe("x 115..458, y 426..479");
  });

  it("D3-SCR-008 the main area is y 47..424, the waveform area x 0..533, the separator x 534 and the parameter column x 535..799", () => {
    expect([MAIN_TOP, MAIN_BOTTOM]).toEqual([47, 424]);
    expect([WAVE_AREA_LEFT, WAVE_AREA_RIGHT]).toEqual([0, 533]);
    expect(PARAM_SEPARATOR_X).toBe(534);
    expect([PARAM_COLUMN_LEFT, PARAM_COLUMN_RIGHT]).toEqual([535, 799]);
  });

  it("D3-SCR-009 the bottom separator is at y 425 and the bottom row is y 426..479", () => {
    expect(BOTTOM_SEPARATOR_Y).toBe(425);
    expect(BOTTOM_ROW.top).toBe(BOTTOM_SEPARATOR_Y + 1);
  });

  it("D3-SCR-024 D3-SCR-025 D3-SCR-026 D3-SCR-022 D3-SCR-028 the symbols and boxes of the top row at their geometry", () => {
    expect(written(ALARM_SYMBOL)).toBe("x 235..268, y 6..39");
    expect([widthOf(ALARM_SYMBOL), heightOf(ALARM_SYMBOL)]).toEqual([34, 34]);
    expect(written(PHYS_BOX)).toBe("x 272..518, y 3..41");
    expect(written(TECH_BOX)).toBe("x 520..743, y 1..44");
    expect(written(PACED_SYMBOL)).toBe("x 82..101, y 2..19");
    expect(written(BATTERY_BODY)).toBe("x 747..792, y 13..32");
    expect(written(BATTERY_TERMINAL)).toBe("x 793..797, y 18..27");
  });

  it("D3-SCR-047 D3-SCR-049 the slots of the therapy window and of the pacer window", () => {
    expect([
      THERAPY_MODE_SLOT_RIGHT,
      THERAPY_PROMPT_SLOT_LEFT,
      THERAPY_PROMPT_SLOT_RIGHT,
      THERAPY_RIGHT_COLUMN_LEFT,
    ]).toEqual([199, 200, 589, 590]);
    expect([PACER_MODE_TEXT_X, PACER_STATUS_CENTRE_X]).toEqual([37, 266]);
    expect([
      PACER_MODE_SLOT_RIGHT,
      PACER_STATUS_SLOT_RIGHT,
      PACER_RATE_SLOT_LEFT,
      PACER_RATE_SLOT_RIGHT,
      PACER_OUTPUT_SLOT_LEFT,
      PACER_OUTPUT_SLOT_RIGHT,
    ]).toEqual([259, 532, 520, 659, 660, 799]);
  });

  it("D3-SCR-053 the three soft-key label slots are x 464..565, 579..680 and 694..795, all y 431..476", () => {
    expect(SOFT_LABEL_SLOTS.map(written)).toEqual([
      "x 464..565, y 431..476",
      "x 579..680, y 431..476",
      "x 694..795, y 431..476",
    ]);
  });

  it("D3-SCR-053 D3-SCR-055 the label shape has its top corners rounded by 5 px and square bottom corners, and the outline of a selected label is 3 px", () => {
    expect(SOFT_LABEL_CORNERS).toEqual({ top: 5, bottom: 0 });
    expect(SOFT_LABEL_SELECTED_EDGE_PX).toBe(3);
    expect(SOFT_LABEL_SLOTS.every((slot) => heightOf(slot) === 46 && widthOf(slot) === 102)).toBe(
      true,
    );
  });

  it("D3-SCR-054 two lines of a label are 23 px apart: cap tops 435.5 and 458.5 as a block centred in the slot", () => {
    expect(SOFT_LABEL_LINE_PITCH).toBe(23);
    const [slot] = SOFT_LABEL_SLOTS;
    const middle = slot.top + heightOf(slot) / 2;
    const tops = [middle - 11.5 - 7, middle + 11.5 - 7];
    expect(tops).toEqual([435.5, 458.5]);
    expect(Math.abs((tops[0] ?? 0) - 437)).toBeLessThanOrEqual(2);
    expect(Math.abs((tops[1] ?? 0) - 460)).toBeLessThanOrEqual(2);
  });

  it("D3-PWR-011 the splash wordmark is centred on (400, 99) and the band edge runs from (0, 350) through (400, 230) to (799, 180)", () => {
    expect([SCREEN_SURFACE.width / 2, SPLASH_WORDMARK.centreY]).toEqual([400, 99]);
    expect(SPLASH_BAND_EDGE.control).toEqual({ x: 400.5, y: 195 });
    expect(splashBandEdgeY(0)).toBeCloseTo(350, 6);
    expect(splashBandEdgeY(400)).toBeCloseTo(230, 1);
    expect(splashBandEdgeY(799)).toBeCloseTo(180, 6);
    expect(splashBandPath()).toContain("M0 350 Q400.5 195 799 180");
    expect(splashBandPath().endsWith("V480 H0 Z")).toBe(true);
  });

  it("D3-SCR-046 the focus box of a block is its edges inset 1 px", () => {
    expect(blockFocusBoxOf(boxOf(535, 47, 799, 139))).toEqual(boxOf(536, 48, 798, 138));
  });

  it("D3-SCR-041 the value of a block is centred between block top + 20 and block bottom: y 114 in an ECG block y 47..161; the Monitor ECG block (y 47..139) starts its value area at block top + 10: y 98", () => {
    expect(valueCentreOf(boxOf(535, 47, 799, 161), "ecgBlock")).toBe(114);
    expect(valueCentreOf(boxOf(535, 47, 799, 139), "ecgBlock")).toBe(98);
    expect(valueCentreOf(boxOf(535, 141, 688, 234), "spo2Block")).toBe(198);
    expect(valueCentreOf(boxOf(535, 47, 799, 139), "spo2Block")).toBe(103);
  });

  it("D3-SCR-079 D3-SCR-088 OQ-2085 the brightness overlay has the opacity 0.05 x (8 - n), never below 0: levels 8 to 11 none, 7 0.05, 2 0.3, 1 0.35", () => {
    expect([BRIGHTNESS_BASE_OPACITY, BRIGHTNESS_STEP_OPACITY]).toEqual([0.4, 0.05]);
    for (const level of [8, 9, 10, 11]) {
      expect(overlayOpacityOf(level), `level ${String(level)}`).toBe(0);
    }
    expect(overlayOpacityOf(7)).toBe(0.05);
    expect(overlayOpacityOf(2)).toBe(0.3);
    expect(overlayOpacityOf(1)).toBe(0.35);
    for (let level = 1; level <= 7; level += 1) {
      expect(overlayOpacityOf(level), `level ${String(level)}`).toBeCloseTo(0.05 * (8 - level), 10);
    }
  });
});
