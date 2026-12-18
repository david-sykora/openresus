import {
  celsiusToFahrenheit,
  displayStep,
  displayTemperature,
  fahrenheitToCelsius,
  kpaToPressure,
  pressureToKpa,
} from "./unit-conversion.js";
import {
  DIASTOLIC_BOUNDS,
  ETCO2_KPA_BOUNDS,
  ETCO2_MMHG_BOUNDS,
  HR_BOUNDS,
  RR_BOUNDS,
  SPO2_BOUNDS,
  SYSTOLIC_BOUNDS,
  TEMPERATURE_BOUNDS,
  kpaToMmHg,
  mmHgToKpa,
} from "./vital-math.js";

import type { Units } from "../shell/units-store.js";
import type { VitalBounds } from "./vital-math.js";

/** The six channels of the mixing desk, in the order they are drawn (MX-40). */
export type ChannelKey = "hr" | "spo2" | "bp" | "etco2" | "rr" | "temperature";

/** One fader of a channel: the single one of most channels, "S" and "D" of the pressure (MX-40). */
export type FaderId = "value" | "systolic" | "diastolic";

/** The range and the steps of a fader in the unit the panel shows (MX-41). */
export interface ChannelScale {
  readonly min: number;
  readonly max: number;
  /** The grid of a drag and the arrow keys. */
  readonly step: number;
  /** The step of the − and + buttons and of PageUp and PageDown. */
  readonly largeStep: number;
  /** Decimal places of a value. */
  readonly decimals: 0 | 1;
}

function whole(bounds: VitalBounds): ChannelScale {
  return { min: bounds.min, max: bounds.max, step: 1, largeStep: bounds.step, decimals: 0 };
}

function pressureScale(which: "systolic" | "diastolic", units: Units): ChannelScale {
  const bounds = which === "systolic" ? SYSTOLIC_BOUNDS : DIASTOLIC_BOUNDS;
  if (units.bloodPressure === "mmHg") {
    return whole(bounds);
  }
  return {
    min: 0,
    max: pressureToKpa(bounds.max),
    step: 0.1,
    largeStep: displayStep(bounds.step, "kPa"),
    decimals: 1,
  };
}

function etco2Scale(units: Units): ChannelScale {
  if (units.etco2 === "mmHg") {
    return whole(ETCO2_MMHG_BOUNDS);
  }
  return {
    min: ETCO2_KPA_BOUNDS.min,
    max: ETCO2_KPA_BOUNDS.max,
    step: ETCO2_KPA_BOUNDS.step,
    largeStep: ETCO2_KPA_BOUNDS.step,
    decimals: 1,
  };
}

function temperatureScale(units: Units): ChannelScale {
  if (units.temperature === "C") {
    return {
      min: TEMPERATURE_BOUNDS.min,
      max: TEMPERATURE_BOUNDS.max,
      step: TEMPERATURE_BOUNDS.step,
      largeStep: TEMPERATURE_BOUNDS.step,
      decimals: 1,
    };
  }
  const step = displayStep(TEMPERATURE_BOUNDS.step, "F");
  return {
    min: celsiusToFahrenheit(TEMPERATURE_BOUNDS.min),
    max: celsiusToFahrenheit(TEMPERATURE_BOUNDS.max),
    step,
    largeStep: step,
    decimals: 1,
  };
}

/**
 * The scale of a fader in the unit of the panel (MX-41): heart rate 0 to 300, SpO2 0 to 100, the
 * pressures 0 to 250 and 0 to 150 mmHg (0 to 33.3 and 0 to 20.0 kPa), EtCO2 0 to 100 mmHg (0 to
 * 13.3 kPa), respiratory rate 0 to 60, temperature 20 to 45 °C (68 to 113 °F). The fader step is 1,
 * or 0.1 for kPa and °C and 0.2 for °F; the large step is the step of the − and + buttons.
 *
 * @param key - The channel.
 * @param id - The fader; the pressure has "systolic" and "diastolic", the others "value".
 * @param units - The units of the panel.
 */
export function channelScale(key: ChannelKey, id: FaderId, units: Units): ChannelScale {
  switch (key) {
    case "hr":
      return whole(HR_BOUNDS);
    case "spo2":
      return whole(SPO2_BOUNDS);
    case "rr":
      return whole(RR_BOUNDS);
    case "bp":
      return pressureScale(id === "diastolic" ? "diastolic" : "systolic", units);
    case "etco2":
      return etco2Scale(units);
    case "temperature":
      return temperatureScale(units);
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/**
 * A stored value (mmHg, °C, whole numbers) as the panel shows it (MX-41).
 *
 * @param key - The channel.
 * @param stored - The value the session stores.
 * @param units - The units of the panel.
 */
export function toDisplayValue(key: ChannelKey, stored: number, units: Units): number {
  switch (key) {
    case "bp":
      return units.bloodPressure === "kPa" ? pressureToKpa(stored) : Math.round(stored);
    case "etco2":
      return units.etco2 === "kPa" ? mmHgToKpa(stored) : Math.round(stored);
    case "temperature":
      return displayTemperature(stored, units.temperature);
    case "hr":
    case "spo2":
    case "rr":
      return Math.round(stored);
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/**
 * A value in the unit the panel shows as the value `setVitals` stores: whole mmHg, whole mmHg of
 * EtCO2, °C with one decimal, whole numbers for the rest (PV-10).
 *
 * @param key - The channel.
 * @param shown - The value in the unit of the panel.
 * @param units - The units of the panel.
 */
export function toStoredValue(key: ChannelKey, shown: number, units: Units): number {
  switch (key) {
    case "bp":
      return units.bloodPressure === "kPa" ? kpaToPressure(shown) : Math.round(shown);
    case "etco2":
      return units.etco2 === "kPa" ? kpaToMmHg(shown) : Math.round(shown);
    case "temperature":
      return units.temperature === "F" ? fahrenheitToCelsius(shown) : Math.round(shown * 10) / 10;
    case "hr":
    case "spo2":
    case "rr":
      return Math.round(shown);
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}
