import { describe, expect, it } from "vitest";

import { BEAT_HEART_OUTLINE } from "./Symbols.js";
import { textWidthPx } from "./text-metrics.js";
import { TYPE_CLASSES } from "./typography.js";
import {
  ALARM_FILL_PADDING_PX,
  BELL_TOP,
  FI_LINE_LEFT_PX,
  HEADER_LABEL,
  HEADER_UNIT,
  HEART,
  HR_HEART,
  LINE_BASELINE_INSET_PX,
  LINE_PART_GAP_PX,
  MAIN_VALUE_CENTRE_X,
  PREFIX_GAP_PX,
  SECONDARY_LINE_PITCH_PX,
  SOURCE_LABEL_ABOVE_BASELINE_PX,
  SOURCE_LABEL_LEFT_PX,
  SPO2_HEART_LEFT_PX,
  SPO2_VALUE_CAP_TOP,
  STARS_FIRST_TOP_BELOW_DIGITS_PX,
  STARS_LEFT_PX,
  STAR_SIZE_PX,
  STARS_PITCH_PX,
  STAR_POSITIONS,
  VALUE_AREA_BOTTOM_INSET_PX,
  VALUE_AREA_TOP,
  VALUE_LABEL_GAP_PX,
  WINDOW_HEART,
  etLabelRight,
  lineBaseline,
  mainValueCapTop,
  valueCapTop,
} from "./window-layout.js";

/** The heights of the windows of the factory page (B8-SCR-011, B8-SCR-046). */
const HR_HEIGHT = 213;
const SPO2_HEIGHT = 212;
const CO2_HEIGHT = 213;
const TEMPERATURE_HEIGHT = 209;

describe("MonitorB8 window geometry", () => {
  it("B8-SCR-038 the label stands at +4, +6 and the unit is centred on x +90 with its capitals at +6", () => {
    expect(HEADER_LABEL).toEqual({ x: 4, capTop: 6 });
    expect(HEADER_UNIT).toEqual({ centreX: 90, capTop: 6 });
  });

  it("B8-SCR-042 the value area runs from +26 to 2 px above the bottom of the window", () => {
    expect(VALUE_AREA_TOP).toBe(26);
    expect(VALUE_AREA_BOTTOM_INSET_PX).toBe(2);
    // The digits sit in the middle of the area, so the gaps above and below differ by at most 1 px.
    const top = valueCapTop(HR_HEIGHT, 100) - VALUE_AREA_TOP;
    const bottom = HR_HEIGHT - VALUE_AREA_BOTTOM_INSET_PX - (valueCapTop(HR_HEIGHT, 100) + 100);
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(1);
  });

  it("B8-SCR-119 the main values are centred on +173 (HR, CO2), +182 (SpO2) and +263 (temperature)", () => {
    expect(MAIN_VALUE_CENTRE_X).toEqual({ hr: 173, spo2: 182, co2: 173, temp: 263 });
  });

  it("B8-SCR-119 the temperature centre is where the old value position put it: the right edge 301 minus half of three digits of valueS", () => {
    const threeDigits = textWidthPx("000", "valueS");
    expect(Math.abs(301 - threeDigits / 2 - MAIN_VALUE_CENTRE_X.temp)).toBeLessThan(0.1);
  });

  it("B8-SCR-119 the digits start at +69 in the HR and CO2 windows, at +60 in the SpO2 window and at +97 in the temperature window (valueS)", () => {
    const xl = TYPE_CLASSES.valueXL.capPx;
    expect(mainValueCapTop("hr", HR_HEIGHT, xl)).toBe(69);
    expect(mainValueCapTop("co2", CO2_HEIGHT, xl)).toBe(69);
    expect(mainValueCapTop("spo2", SPO2_HEIGHT, xl)).toBe(60);
    expect(SPO2_VALUE_CAP_TOP).toBe(60);
    expect(mainValueCapTop("temp", TEMPERATURE_HEIGHT, TYPE_CLASSES.valueS.capPx)).toBe(97);
    expect(valueCapTop(SPO2_HEIGHT, xl)).toBe(68);
  });

  it("B8-SCR-119 OQ-1368 Et ends 8 px left of the left edge of a two-digit value centred on +173: +99.3", () => {
    expect(VALUE_LABEL_GAP_PX).toBe(8);
    expect(etLabelRight()).toBeCloseTo(173 - textWidthPx("00", "valueXL") / 2 - 8, 6);
    expect(etLabelRight()).toBeCloseTo(99.3, 1);
  });

  it("B8-SCR-119 OQ-1368 the lines PR, Fi and RR: the baseline of the lowest is 14 px above the bottom, Fi 31 px above RR and at +8, 18 px between two parts", () => {
    expect(LINE_BASELINE_INSET_PX).toBe(14);
    expect(lineBaseline(SPO2_HEIGHT)).toBe(198);
    expect(lineBaseline(CO2_HEIGHT)).toBe(199);
    expect(SECONDARY_LINE_PITCH_PX).toBe(31);
    expect(FI_LINE_LEFT_PX).toBe(8);
    expect(LINE_PART_GAP_PX).toBe(18);
  });

  it("B8-SCR-119 the source label stands at +23 with its baseline 3 px above the baseline of the digits: +166 in the HR window", () => {
    expect(SOURCE_LABEL_LEFT_PX).toBe(23);
    expect(SOURCE_LABEL_ABOVE_BASELINE_PX).toBe(3);
    const digitBaseline = mainValueCapTop("hr", HR_HEIGHT, 100) + 100;
    expect(digitBaseline - SOURCE_LABEL_ABOVE_BASELINE_PX).toBe(166);
  });

  it("B8-ECG-027 B8-SCR-119 OQ-1369 the beat heart of the HR window is 12 x 10 px at x +297..+308, y +26..+35, and the SpO2 heart is at +8 (OQ-1438)", () => {
    expect(HR_HEART).toEqual({ left: 297, top: 26 });
    expect(WINDOW_HEART).toEqual({ width: 12, height: 10 });
    // The last ink column is +308 and the last row +35.
    expect(HR_HEART.left + WINDOW_HEART.width - 1).toBe(308);
    expect(HR_HEART.top + WINDOW_HEART.height - 1).toBe(35);
    // The drawing fills the box: its points run from the left edge to the right edge and from the
    // top to the tip at the bottom, with at most half a pixel of curve outside.
    const numbers = (BEAT_HEART_OUTLINE.match(/-?[\d.]+/gu) ?? []).map(Number);
    const xs = numbers.filter((_value, index) => index % 2 === 0);
    const ys = numbers.filter((_value, index) => index % 2 === 1);
    expect(Math.max(...ys)).toBe(WINDOW_HEART.height);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-0.5);
    expect(Math.max(...xs)).toBeLessThanOrEqual(WINDOW_HEART.width + 0.5);
    expect(Math.max(...xs)).toBeGreaterThan(WINDOW_HEART.width - 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.5);
    expect(SPO2_HEART_LEFT_PX).toBe(8);
    // The heart of the ECG menu keeps its size (B8-ECG-051).
    expect(HEART).toEqual({ width: 16, height: 14 });
  });

  it("B8-SPO-004 B8-SCR-119 OQ-1438 the signal asterisks are 8 x 8 px at +51, the tops 48, 66 and 83 px below the top of the digits", () => {
    expect([STAR_SIZE_PX, STARS_LEFT_PX, STAR_POSITIONS]).toEqual([8, 51, 3]);
    const tops = [0, 1, 2].map(
      (position) => STARS_FIRST_TOP_BELOW_DIGITS_PX + Math.round(position * STARS_PITCH_PX),
    );
    expect(tops).toEqual([48, 66, 83]);
    expect(STARS_PITCH_PX).toBe(17.5);
  });

  it("B8-SCR-045 OQ-1427 OQ-1370 the fill of a window in alarm has 4 px of padding around the digits; the sub-value prefix stands 4 px before the low limit; the bell starts at +5", () => {
    expect(ALARM_FILL_PADDING_PX).toBe(4);
    expect(PREFIX_GAP_PX).toBe(4);
    expect(BELL_TOP).toBe(5);
  });
});
