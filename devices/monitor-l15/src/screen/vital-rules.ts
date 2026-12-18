import type { SetupProfile } from "../setup-profile.js";

/**
 * The value rules of the vital areas (L15-SCR-030 to L15-SCR-036, L15-SCR-086):
 * pure functions from the patient's numbers to what an area shows. Components
 * only draw the result (UI-41).
 */

/** What a value field shows. */
export interface TextValue {
  readonly kind: "text";
  readonly text: string;
}

/** The three bars of L15-SCR-091. */
export interface DashesValue {
  readonly kind: "dashes";
}

/** An empty field. */
export interface BlankValue {
  readonly kind: "blank";
}

/** The content of one value field. */
export type ValueState = TextValue | DashesValue | BlankValue;

/** The unit of the EtCO2 value (L15-SCR-035). */
export type Co2Unit = SetupProfile["monitoring"]["co2Units"];

/** HR is shown for 20 to 300 bpm (L15-SCR-032). */
export const HR_RANGE_BPM = { min: 20, max: 300 } as const;

/** SpO2 is shown for 50 to 100 %, below 50 as `<50` (L15-SCR-034). */
export const SPO2_RANGE_PERCENT = { min: 50, max: 100 } as const;

/** No EtCO2 value while CO2 is 3.5 mmHg or less (L15-SCR-035). */
export const ETCO2_MIN_MMHG = 3.5;

/** TEMP is valid for 24.8 to 45.2 degrees Celsius (L15-SCR-086, OQ-238). */
export const TEMP_RANGE_C = { min: 24.8, max: 45.2 } as const;

/** kPa per mmHg for the EtCO2 unit (OQ-239). */
export const KPA_PER_MMHG = 0.133322;

/** mmHg per Vol % of CO2 at the reference pressure of 760 mmHg (OQ-239). */
export const MMHG_PER_VOL_PERCENT = 7.6;

/** Perfusion index in percent at which the pulse strength bar is full (OQ-235). */
export const PULSE_BAR_FULL_INDEX_PERCENT = 10;

const DASHES: DashesValue = { kind: "dashes" };
const BLANK: BlankValue = { kind: "blank" };
const FAHRENHEIT_OFFSET = 32;
const FAHRENHEIT_PER_CELSIUS = 1.8;

/** A value field with this text. */
export function text(value: string): TextValue {
  return { kind: "text", text: value };
}

/** The dashes value. */
export function dashes(): ValueState {
  return DASHES;
}

/** The empty value. */
export function blank(): ValueState {
  return BLANK;
}

/**
 * A whole number as a value field.
 *
 * @param value - The number, or `null`/`undefined` when there is none.
 * @param empty - What an absent number shows.
 * @returns The rounded number as text, or `empty`.
 */
export function wholeNumber(value: number | null | undefined, empty: ValueState): ValueState {
  return value === null || value === undefined ? empty : text(String(Math.round(value)));
}

/**
 * The heart rate of a pulse or an ECG (L15-SCR-032).
 *
 * @param bpm - The rate, or `null`.
 * @returns The rate for 20 to 300 bpm, else dashes.
 */
export function heartRateValue(bpm: number | null): ValueState {
  if (bpm === null || bpm < HR_RANGE_BPM.min || bpm > HR_RANGE_BPM.max) {
    return DASHES;
  }
  return text(String(Math.round(bpm)));
}

/**
 * The SpO2 value (L15-SCR-034).
 *
 * @param percent - The saturation, or `null`.
 * @returns Dashes when absent; `below` for less than 50 %; else the rounded value up to 100.
 */
export function spo2Value(percent: number | null, below: string): ValueState {
  if (percent === null) {
    return DASHES;
  }
  if (percent < SPO2_RANGE_PERCENT.min) {
    return text(below);
  }
  return text(String(Math.min(SPO2_RANGE_PERCENT.max, Math.round(percent))));
}

/**
 * The EtCO2 value in the unit of the setup profile (L15-SCR-035).
 *
 * @param mmHg - The EtCO2 in mmHg, or `null`.
 * @param unit - The unit.
 * @returns Dashes while the value is absent or 3.5 mmHg or less.
 */
export function etco2Value(mmHg: number | null, unit: Co2Unit): ValueState {
  if (mmHg === null || mmHg <= ETCO2_MIN_MMHG) {
    return DASHES;
  }
  switch (unit) {
    case "mmHg":
      return text(String(Math.round(mmHg)));
    case "kPa":
      return text((mmHg * KPA_PER_MMHG).toFixed(1));
    case "volPercent":
      return text((mmHg / MMHG_PER_VOL_PERCENT).toFixed(1));
  }
}

/**
 * The temperature with one decimal (L15-SCR-086).
 *
 * @param celsius - The temperature in degrees Celsius, or `null`.
 * @param unit - `celsius` or `fahrenheit`.
 * @returns Blank until a valid temperature exists.
 */
export function temperatureValue(
  celsius: number | null,
  unit: SetupProfile["monitoring"]["temperatureUnit"],
): ValueState {
  if (celsius === null || celsius < TEMP_RANGE_C.min || celsius > TEMP_RANGE_C.max) {
    return BLANK;
  }
  const shown = unit === "celsius" ? celsius : celsius * FAHRENHEIT_PER_CELSIUS + FAHRENHEIT_OFFSET;
  return text(shown.toFixed(1));
}

/**
 * The fill of the pulse strength bar (L15-SCR-082).
 *
 * @param perfusionIndex - Perfusion index in percent, or `null`.
 * @returns A share from 0 to 1.
 */
export function pulseBarFill(perfusionIndex: number | null): number {
  if (perfusionIndex === null) {
    return 0;
  }
  return Math.min(1, Math.max(0, perfusionIndex / PULSE_BAR_FULL_INDEX_PERCENT));
}
