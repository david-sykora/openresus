import { WAVEFORM_AREA, WAVEFORM_AREA_LEFT_WITH_PANEL, boxOf } from "./layout.js";
import { TYPE_CLASSES } from "./typography.js";

import type { ScreenBox } from "./layout.js";

/** The waveform fields of the factory page, top to bottom (B8-SCR-011). */
export type FieldId = "ecg1" | "ecg2" | "pleth" | "co2";

/** The first and last row of each field, aligned with its window (B8-SCR-011, B8-SCR-027). */
const FIELD_ROWS: Readonly<Record<FieldId, readonly [number, number]>> = {
  ecg1: [108, 213],
  ecg2: [214, 320],
  pleth: [321, 532],
  co2: [533, 745],
};

/** Where the waveform area stands: its left edge and width, from the panel (B8-SCR-033). */
export interface WaveformArea {
  /** The left edge, 0 or 642. */
  readonly left: number;
  /** The width up to x 958. */
  readonly width: number;
}

/** The waveform area with and without an open menu panel (B8-SCR-007, B8-SCR-033). */
export function areaWithPanel(panelOpen: boolean): WaveformArea {
  const left = panelOpen ? WAVEFORM_AREA_LEFT_WITH_PANEL : WAVEFORM_AREA.left;
  return { left, width: WAVEFORM_AREA.left + WAVEFORM_AREA.width - left };
}

/**
 * The box of a field in the waveform area: as wide as the area, as high as its row, no outline
 * (B8-SCR-027).
 *
 * @param id - The field.
 * @param area - The waveform area.
 * @returns The box.
 */
export function fieldBox(id: FieldId, area: WaveformArea): ScreenBox {
  const { [id]: rows } = FIELD_ROWS;
  return boxOf(area.left, rows[0], area.left + area.width - 1, rows[1]);
}

/** The label of a field with its left ink edge at +10 and its capitals at +15 (B8-SCR-028). */
export const FIELD_LABEL = { x: 10, capTop: 15 } as const;

/** The optional second line of a field: left edge +10, capitals at +41 (B8-SCR-028). */
export const FIELD_SUB = { x: 10, capTop: 41 } as const;

/** The ECG calibration bar: x +110..+119, 10 px wide (B8-SCR-029). */
export const CAL_BAR = { x: 110, width: 10 } as const;

/**
 * The text `1 mV` starts 5 px right of the bar, which puts its left ink edge at +127 with the
 * left side bearing of its first character, about 2 px (B8-SCR-029).
 */
export const CAL_TEXT_GAP_PX = 5;

/** The baseline of the text `1 mV` is this far above the baseline row of the trace, so the text stands on the trace (B8-SCR-029). */
export const CAL_TEXT_ABOVE_BASELINE_PX = 1;

/** The pleth bracket: 3 px wide at +90..+92 (B8-SCR-030). */
export const BRACKET = { x: 90, width: 3 } as const;

/**
 * The ticks of the pleth bracket, pointing right: 6 px long and 2 px high (OQ-1426:
 * B8-SCR-030 gives their number only).
 */
export const BRACKET_TICK = { length: 6, height: 2 } as const;

/** The capitals of the pleth scale number stand at +5 (B8-SCR-030). */
export const BRACKET_NUMBER_CAP_TOP = 5;

/** The bracket is cut 3 px below the bottom of the scale number, at +18 (B8-SCR-030, OQ-1426). */
export const BRACKET_NUMBER_GAP_PX = 3;

/**
 * The pleth scale: at size `1x` a pulse is 0.49 of the row height peak to peak, `2x`, `4x` and `8x`
 * multiply it (B8-SPO-006, B8-SCR-030).
 */
export const PLETH_SCALE_SHARE_AT_1X = 0.49;

/** The bracket at `1x` is centred this many px above the middle of the field (B8-SCR-030). */
export const BRACKET_CENTRE_ABOVE_MIDDLE_PX = 3;

/** Absorbs the error of a product of decimals (`100 x 0.49` is `49.00000000000001`) before a number is rounded up. */
const ROUNDING_SLACK = 1e-9;

/** The size factor shown at the top of the pleth bracket for each `spo2.size` (OQ-1426). */
export const PLETH_SIZE_FACTOR = { "1x": 1, "2x": 2, "4x": 4, "8x": 8 } as const;

/** What the pleth field draws at a size: the pulse height, the bracket and the row of the foot (B8-SCR-030, B8-SPO-006). */
export interface PlethScale {
  /** The peak-to-peak height of a pulse with a perfusion index of 1 % or more, in px. */
  readonly pulsePx: number;
  /** The height of the bracket: the pulse height, cut so that its top is not above +18. */
  readonly heightPx: number;
  /** The row of the foot of the bracket and of the trace baseline, in px from the top of the field. */
  readonly baselineY: number;
}

/**
 * The scale of the pleth field. At `1x` the bracket is 0.49 of the field height, rounded up, centred
 * 3 px above the middle of the field; its foot is the baseline of the trace, flat or not. At larger
 * sizes it rises from the same foot by the pulse height of the size, not above +18 (B8-SCR-030,
 * B8-SPO-006, OQ-1425, OQ-1426).
 *
 * @param fieldHeight - The height of the field.
 * @param factor - The factor of `spo2.size`: 1, 2, 4 or 8.
 * @returns The pulse height, the bracket height and the foot.
 */
export function plethScaleOf(fieldHeight: number, factor: number): PlethScale {
  const unitPx = Math.ceil(fieldHeight * PLETH_SCALE_SHARE_AT_1X - ROUNDING_SLACK);
  const centre = Math.floor(fieldHeight / 2) - BRACKET_CENTRE_ABOVE_MIDDLE_PX;
  const baselineY = centre - Math.floor(unitPx / 2) + unitPx;
  const pulsePx = Math.ceil(fieldHeight * PLETH_SCALE_SHARE_AT_1X * factor - ROUNDING_SLACK);
  const topLimit = BRACKET_NUMBER_CAP_TOP + TYPE_CLASSES.waveSub.capPx + BRACKET_NUMBER_GAP_PX;
  return { pulsePx, heightPx: Math.min(pulsePx, baselineY - topLimit), baselineY };
}

/** Px per mV of each `ecg.size`: `1x` is 10 mm/mV = 34 px (B8-ECG-012, B8-SCR-002). */
export const ECG_PX_PER_MV = { "0.5x": 17, "1x": 34, "2x": 68, "4x": 136 } as const;

/**
 * The line of a flat ECG or pleth trace: the vertical centre of the field (OQ-1425: the
 * specification gives no baseline for a row without signal).
 *
 * @param fieldHeight - The height of the field.
 * @returns The row of the line, in px from the top of the field.
 */
export function centreLineY(fieldHeight: number): number {
  return Math.floor(fieldHeight / 2);
}

/** The flat CO2 line lies at zero, this many px above the bottom edge of the field (B8-CO2-005, OQ-1425). */
export const CO2_ZERO_INSET_PX = 2;

/**
 * The line of a flat CO2 trace: zero, at the bottom of the field (B8-CO2-005, B8-CO2-008, OQ-1425).
 *
 * @param fieldHeight - The height of the field.
 * @returns The row of the line, in px from the top of the field.
 */
export function zeroLineY(fieldHeight: number): number {
  return fieldHeight - 1 - CO2_ZERO_INSET_PX;
}

/**
 * The CO2 scale labels stand at +90 like the pleth scale number: the top value at the top of the
 * row and `0` this many px above the zero line (B8-CO2-005, OQ-1440).
 */
export const SCALE_LABEL = { x: 90, topCapTop: 2, zeroGapPx: 2 } as const;
