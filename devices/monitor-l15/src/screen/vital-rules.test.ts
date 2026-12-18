import { describe, expect, it } from "vitest";

import {
  blank,
  dashes,
  etco2Value,
  heartRateValue,
  pulseBarFill,
  spo2Value,
  temperatureValue,
  text,
  wholeNumber,
} from "./vital-rules.js";

describe("heartRateValue", () => {
  it.each([
    [20, text("20")],
    [80.4, text("80")],
    [300, text("300")],
  ])("L15-SCR-032 shows %s bpm as a number", (bpm, expected) => {
    expect(heartRateValue(bpm)).toEqual(expected);
  });

  it.each([null, 19, 301, 0])("L15-SCR-032 shows dashes for %s bpm", (bpm) => {
    expect(heartRateValue(bpm)).toEqual(dashes());
  });
});

describe("spo2Value", () => {
  it("L15-SCR-034 shows dashes without a value", () => {
    expect(spo2Value(null, "<50")).toEqual(dashes());
  });

  it("L15-SCR-034 shows the text for below 50 % as given", () => {
    expect(spo2Value(49, "<50")).toEqual(text("<50"));
  });

  it.each([
    [50, "50"],
    [97.6, "98"],
    [100, "100"],
    [101, "100"],
  ])("L15-SCR-034 shows %s % as %s", (percent, shown) => {
    expect(spo2Value(percent, "<50")).toEqual(text(shown));
  });
});

describe("etco2Value", () => {
  it.each([null, 3.5, 2, 0])("L15-SCR-035 shows dashes for %s mmHg", (mmHg) => {
    expect(etco2Value(mmHg, "mmHg")).toEqual(dashes());
  });

  it("L15-SCR-035 shows whole mmHg", () => {
    expect(etco2Value(37.6, "mmHg")).toEqual(text("38"));
  });

  it("L15-SCR-035 converts to kPa with one decimal (OQ-239)", () => {
    expect(etco2Value(37.5, "kPa")).toEqual(text("5.0"));
  });

  it("L15-SCR-035 converts to Vol % with one decimal (OQ-239)", () => {
    expect(etco2Value(38, "volPercent")).toEqual(text("5.0"));
  });
});

describe("temperatureValue", () => {
  it.each([null, 24.7, 45.3])("L15-SCR-086 shows nothing for %s", (celsius) => {
    expect(temperatureValue(celsius, "celsius")).toEqual(blank());
  });

  it("L15-SCR-086 shows degrees Celsius with one decimal", () => {
    expect(temperatureValue(36.84, "celsius")).toEqual(text("36.8"));
  });

  it("L15-SCR-086 converts to degrees Fahrenheit", () => {
    expect(temperatureValue(37, "fahrenheit")).toEqual(text("98.6"));
  });
});

describe("wholeNumber", () => {
  it("L15-SCR-036 rounds a number and uses the empty value for none", () => {
    expect(wholeNumber(7.5, dashes())).toEqual(text("8"));
    expect(wholeNumber(null, blank())).toEqual(blank());
    expect(wholeNumber(undefined, dashes())).toEqual(dashes());
  });
});

describe("pulseBarFill", () => {
  it.each([
    [null, 0],
    [-1, 0],
    [5, 0.5],
    [10, 1],
    [30, 1],
  ])("L15-SCR-082 fills the bar for a perfusion index of %s to %s", (index, fill) => {
    expect(pulseBarFill(index)).toBe(fill);
  });
});
