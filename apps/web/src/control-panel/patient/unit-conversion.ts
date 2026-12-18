import { MAX_TEMPERATURE_C, MIN_TEMPERATURE_C } from "@openresus/protocol";

import { DIASTOLIC_BOUNDS, SYSTOLIC_BOUNDS } from "./vital-math.js";

import type { PressureUnit, TemperatureUnit } from "../shell/units-store.js";
import type { VitalBounds } from "./vital-math.js";

/** mmHg in one kPa for blood pressure (PV-10). EtCO2 keeps its own factor. */
const MMHG_PER_KPA = 7.5;

/** Fahrenheit degrees in one Celsius degree. */
const FAHRENHEIT_PER_CELSIUS = 9 / 5;

/** The Fahrenheit reading of 0 °C. */
const FAHRENHEIT_AT_ZERO = 32;

/** One step of the displayed temperature in °F, which is one step of 0.1 °C. */
const FAHRENHEIT_STEP = 0.2;

/** One step of the displayed blood pressure in kPa, which is 5 mmHg rounded to 0.1. */
const KPA_STEP = 0.7;

function roundToTenth(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Converts a temperature from °C to °F, rounded to 0.1 (PV-10).
 *
 * @param celsius - The stored value.
 */
export function celsiusToFahrenheit(celsius: number): number {
  return roundToTenth(celsius * FAHRENHEIT_PER_CELSIUS + FAHRENHEIT_AT_ZERO);
}

/**
 * Converts a typed temperature from °F to °C, rounded to 0.1, which is what `setVitals` stores.
 *
 * @param fahrenheit - The typed value.
 */
export function fahrenheitToCelsius(fahrenheit: number): number {
  return roundToTenth((fahrenheit - FAHRENHEIT_AT_ZERO) / FAHRENHEIT_PER_CELSIUS);
}

/**
 * Converts a blood pressure from mmHg to kPa, rounded to 0.1 (PV-10).
 *
 * @param mmHg - The stored value.
 */
export function pressureToKpa(mmHg: number): number {
  return roundToTenth(mmHg / MMHG_PER_KPA);
}

/**
 * Converts a typed blood pressure from kPa to whole mmHg, which is what `setVitals` stores.
 *
 * @param kPa - The typed value.
 */
export function kpaToPressure(kPa: number): number {
  return Math.round(kPa * MMHG_PER_KPA);
}

/**
 * The temperature as the unit shows it, with one decimal.
 *
 * @param celsius - The stored value.
 * @param unit - The unit of the panel.
 */
export function displayTemperature(celsius: number, unit: TemperatureUnit): number {
  return unit === "F" ? celsiusToFahrenheit(celsius) : celsius;
}

/**
 * The blood pressure as the unit shows it: whole mmHg or kPa with one decimal.
 *
 * @param mmHg - The stored value.
 * @param unit - The unit of the panel.
 */
export function displayPressure(mmHg: number, unit: PressureUnit): number {
  return unit === "kPa" ? pressureToKpa(mmHg) : Math.round(mmHg);
}

/**
 * The bounds a typed temperature must lie in, in the unit of the panel: the protocol bounds
 * converted (68 to 113 °F).
 *
 * @param unit - The unit of the panel.
 */
export function temperatureEntryBounds(unit: TemperatureUnit): VitalBounds {
  return unit === "F"
    ? {
        min: celsiusToFahrenheit(MIN_TEMPERATURE_C),
        max: celsiusToFahrenheit(MAX_TEMPERATURE_C),
        step: 0.1,
      }
    : { min: MIN_TEMPERATURE_C, max: MAX_TEMPERATURE_C, step: 0.1 };
}

/** The bounds of the two typed pressures in the unit of the panel. */
export interface PressureEntryBounds {
  readonly systolic: VitalBounds;
  readonly diastolic: VitalBounds;
}

/**
 * The bounds a typed systolic and diastolic pressure must lie in, in the unit of the panel: the
 * protocol bounds converted (0 to 33.3 and 0 to 20.0 kPa).
 *
 * @param unit - The unit of the panel.
 */
export function pressureEntryBounds(unit: PressureUnit): PressureEntryBounds {
  if (unit === "mmHg") {
    return { systolic: SYSTOLIC_BOUNDS, diastolic: DIASTOLIC_BOUNDS };
  }
  return {
    systolic: { min: 0, max: pressureToKpa(SYSTOLIC_BOUNDS.max), step: 0.1 },
    diastolic: { min: 0, max: pressureToKpa(DIASTOLIC_BOUNDS.max), step: 0.1 },
  };
}

/**
 * The step a button states in its name, in the unit of the panel (the value changes by the step of
 * the stored unit).
 *
 * @param stored - The step in the stored unit.
 * @param unit - The unit of the panel: `F` or `kPa` change it, the others keep it.
 */
export function displayStep(stored: number, unit: TemperatureUnit | PressureUnit): number {
  if (unit === "F") {
    return FAHRENHEIT_STEP;
  }
  return unit === "kPa" ? KPA_STEP : stored;
}
