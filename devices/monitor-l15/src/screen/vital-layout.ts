/**
 * Geometry of the vital column (L15-SCR-019, L15-SCR-080 to L15-SCR-087,
 * L15-SCR-091): the heights of the areas and the positions inside each area.
 * `y` values are relative to the top of the area, `x` values are absolute;
 * a baseline is the end of the `y` range the specification gives for the
 * digits.
 */

/** A vital area of the column. `temp` takes the place of `p2` (L15-SCR-086). */
export type VitalAreaId = "hr" | "spo2" | "co2" | "p1" | "p2" | "temp" | "nibp";

/** Reference heights of the areas with all six present (L15-SCR-019: 75, 58, 58, 97, 96, 96). */
export const VITAL_AREA_HEIGHT: Readonly<Record<VitalAreaId, number>> = {
  hr: 75,
  spo2: 58,
  co2: 58,
  p1: 97,
  p2: 96,
  temp: 96,
  nibp: 96,
};

/** The alarm bell: 14 x 14 px at x 6 (L15-SCR-021); the `y` differs per area. */
export const BELL = { x: 6, width: 14, height: 14 } as const;

/** Top of the bell relative to the area top (L15-SCR-081 to L15-SCR-085; the others follow the CO2 area, OQ-230). */
export const BELL_TOP: Readonly<Record<VitalAreaId, number>> = {
  hr: 20,
  spo2: 20,
  co2: 19,
  p1: 19,
  p2: 19,
  temp: 19,
  nibp: 19,
};

/** HR area (L15-SCR-081): value right aligned at x 117, digits at +27..+64. */
export const HR_AREA = { valueRight: 117, valueBaseline: 64 } as const;

/** SpO2 area (L15-SCR-082): pulse strength bar 10 x 34 px at x 23..33, +21..+55; value at x 118, baseline +55. */
export const SPO2_AREA = {
  pulseBar: { x: 23, y: 21, width: 10, height: 34 },
  valueRight: 118,
  valueBaseline: 55,
} as const;

/** CO2 area (L15-SCR-083): RR at x 7..28, +38..+55; EtCO2 at x 118, +19..+53. */
export const CO2_AREA = {
  rrLeft: 7,
  rrBaseline: 55,
  valueRight: 118,
  valueBaseline: 53,
} as const;

/** Pressure areas and TEMP (L15-SCR-084, L15-SCR-086): systolic +19..+53, diastolic +57..+91, mean at x 7..39, +75..+92. */
export const PRESSURE_AREA = {
  valueRight: 118,
  primaryBaseline: 53,
  secondaryBaseline: 91,
  meanLeft: 7,
  meanBaseline: 92,
} as const;

/** NIBP area (L15-SCR-085): systolic +19..+53, diastolic +57..+91, MAP at x 4..36, +73..+91, countdown at x 4..39, +41..+54. */
export const NIBP_AREA = {
  valueRight: 118,
  primaryBaseline: 53,
  secondaryBaseline: 91,
  meanLeft: 4,
  meanBaseline: 91,
  countdownLeft: 4,
  countdownBaseline: 54,
} as const;

/**
 * Value dashes (L15-SCR-091): three bars about 9 x 4 px with 6 px gaps at the
 * digit mid height, right aligned at x 117.
 */
export const VALUE_DASHES = { count: 3, barWidth: 9, barHeight: 4, gap: 6, right: 117 } as const;

/** Alarm bell cross: line width of the red cross over the bell while alarms are off (L15-SCR-021). */
export const BELL_CROSS_WIDTH = 2;

/** Outline of the pulse strength bar, in px (L15-SCR-082: outline and fill in the area colour). */
export const PULSE_BAR_STROKE = 1;

/**
 * Reference height of an area.
 *
 * @param id - The area.
 * @returns The height in px.
 */
export function areaHeight(id: VitalAreaId): number {
  return new Map(Object.entries(VITAL_AREA_HEIGHT)).get(id) ?? 0;
}

/**
 * Top of the bell of an area, relative to the area top.
 *
 * @param id - The area.
 * @returns The offset in px.
 */
export function bellTop(id: VitalAreaId): number {
  return new Map(Object.entries(BELL_TOP)).get(id) ?? 0;
}
