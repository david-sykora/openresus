import { describe, expect, it } from "vitest";

import {
  celsiusToFahrenheit,
  displayPressure,
  displayStep,
  displayTemperature,
  fahrenheitToCelsius,
  kpaToPressure,
  pressureEntryBounds,
  pressureToKpa,
  temperatureEntryBounds,
} from "./unit-conversion.js";
import { vitalEntryValid } from "./vital-math.js";

describe("unit conversion", () => {
  it("PV-10 converts °C to °F with one decimal: F = C x 9 / 5 + 32", () => {
    expect(celsiusToFahrenheit(36.8)).toBe(98.2);
    expect(celsiusToFahrenheit(37)).toBe(98.6);
    expect(celsiusToFahrenheit(20)).toBe(68);
    expect(celsiusToFahrenheit(45)).toBe(113);
    expect(celsiusToFahrenheit(0)).toBe(32);
    expect(celsiusToFahrenheit(-17.8)).toBe(0);
  });

  it("PV-10 converts a typed °F back to °C with one decimal, which is what is stored", () => {
    expect(fahrenheitToCelsius(98.6)).toBe(37);
    expect(fahrenheitToCelsius(68)).toBe(20);
    expect(fahrenheitToCelsius(113)).toBe(45);
    expect(fahrenheitToCelsius(32)).toBe(0);
  });

  it("PV-10 accepts a typed temperature from 68.0 to 113.0 °F, the protocol bounds 20 and 45 °C converted", () => {
    const bounds = temperatureEntryBounds("F");
    expect(bounds).toEqual({ min: 68, max: 113, step: 0.1 });
    expect(vitalEntryValid(68, bounds)).toBe(true);
    expect(vitalEntryValid(67.9, bounds)).toBe(false);
    expect(vitalEntryValid(113, bounds)).toBe(true);
    expect(vitalEntryValid(113.1, bounds)).toBe(false);
    expect(fahrenheitToCelsius(68)).toBe(20);
    expect(fahrenheitToCelsius(113)).toBe(45);
    expect(temperatureEntryBounds("C")).toEqual({ min: 20, max: 45, step: 0.1 });
  });

  it("PV-10 converts blood pressure mmHg to kPa with one decimal: kPa = mmHg / 7.5", () => {
    expect(pressureToKpa(120)).toBe(16);
    expect(pressureToKpa(80)).toBe(10.7);
    expect(pressureToKpa(0)).toBe(0);
    expect(pressureToKpa(250)).toBe(33.3);
    expect(pressureToKpa(150)).toBe(20);
  });

  it("PV-10 converts a typed kPa back to whole mmHg", () => {
    expect(kpaToPressure(16)).toBe(120);
    expect(kpaToPressure(10.7)).toBe(80);
    expect(kpaToPressure(0)).toBe(0);
    expect(kpaToPressure(33.3)).toBe(250);
    expect(kpaToPressure(20)).toBe(150);
  });

  it("PV-10 accepts a typed pressure up to 33.3 and 20.0 kPa, the protocol bounds 250 and 150 mmHg converted", () => {
    const bounds = pressureEntryBounds("kPa");
    expect(bounds.systolic.max).toBe(33.3);
    expect(bounds.diastolic.max).toBe(20);
    expect(vitalEntryValid(33.3, bounds.systolic)).toBe(true);
    expect(vitalEntryValid(33.4, bounds.systolic)).toBe(false);
    expect(vitalEntryValid(20, bounds.diastolic)).toBe(true);
    expect(vitalEntryValid(20.1, bounds.diastolic)).toBe(false);
    expect(vitalEntryValid(0, bounds.systolic)).toBe(true);
    expect(vitalEntryValid(-0.1, bounds.systolic)).toBe(false);
    expect(kpaToPressure(33.3)).toBe(250);
    expect(kpaToPressure(20)).toBe(150);
    expect(pressureEntryBounds("mmHg")).toEqual({
      systolic: { min: 0, max: 250, step: 5 },
      diastolic: { min: 0, max: 150, step: 5 },
    });
  });

  it("PV-10 shows a stored value in the unit of the panel and states the step in that unit", () => {
    expect(displayTemperature(36.8, "C")).toBe(36.8);
    expect(displayTemperature(36.8, "F")).toBe(98.2);
    expect(displayPressure(120, "mmHg")).toBe(120);
    expect(displayPressure(120, "kPa")).toBe(16);
    expect(displayStep(0.1, "C")).toBe(0.1);
    expect(displayStep(0.1, "F")).toBe(0.2);
    expect(displayStep(5, "mmHg")).toBe(5);
    expect(displayStep(5, "kPa")).toBe(0.7);
  });
});
