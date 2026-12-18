import { describe, expect, it } from "vitest";

import {
  CO2_READY_MS,
  CO2_SPEEDS,
  CO2_UNITS,
  CO2_UPDATE_MS,
  SCALE_INDEXES,
  co2FieldValue,
  scaleIndexOfMax,
  scaleMaxOf,
  scaleMidOf,
  scaleRowKey,
} from "./co2.js";

describe("the CO2 scales and values", () => {
  it("C3-CO2-005 offers the scales 0 - 60, 0 - 80 and 0 - 100 mmHg and 0 - 8.0, 0 - 10.7 and 0 - 13.3 kPa", () => {
    expect(SCALE_INDEXES.map((index) => scaleRowKey("mmHg", index))).toEqual([
      "device.monitorC3.menu.scale.s60",
      "device.monitorC3.menu.scale.s80",
      "device.monitorC3.menu.scale.s100",
    ]);
    expect(SCALE_INDEXES.map((index) => scaleRowKey("kPa", index))).toEqual([
      "device.monitorC3.menu.scale.k80",
      "device.monitorC3.menu.scale.k107",
      "device.monitorC3.menu.scale.k133",
    ]);
    expect(SCALE_INDEXES.map(scaleMaxOf)).toEqual([60, 80, 100]);
  });

  it("C3-CO2-005 OQ-609 labels the middle of the scales 30, 40, 50 mmHg and 4.0, 5.3, 6.7 kPa", () => {
    expect(SCALE_INDEXES.map((index) => scaleMidOf("mmHg", index))).toEqual([30, 40, 50]);
    expect(SCALE_INDEXES.map((index) => scaleMidOf("kPa", index))).toEqual([4, 5.3, 6.7]);
  });

  it("C3-CO2-005 takes the scale of the setup field co2.scaleMaxMmHg and the speeds 3.13 to 25 mm/s", () => {
    expect(([60, 80, 100] as const).map(scaleIndexOfMax)).toEqual([0, 1, 2]);
    expect(CO2_SPEEDS).toEqual([3.13, 6.25, 12.5, 25]);
  });

  it("C3-CO2-008 offers the units mmHg and kPa", () => {
    expect(CO2_UNITS).toEqual(["mmHg", "kPa"]);
  });

  it("C3-CO2-003 shows the server etco2 as an integer from 1 to 100 mmHg and the bars outside", () => {
    expect(co2FieldValue(38.4)).toBe(38);
    expect(co2FieldValue(1)).toBe(1);
    expect(co2FieldValue(100)).toBe(100);
    expect(co2FieldValue(0.4)).toBeUndefined();
    expect(co2FieldValue(0)).toBeUndefined();
    expect(co2FieldValue(null)).toBeUndefined();
  });

  it("C3-CO2-002 C3-CO2-003 OQ-608 makes the sensor ready after 5 s and updates the value at least every 10 s", () => {
    expect(CO2_READY_MS).toBe(5000);
    expect(CO2_UPDATE_MS).toBe(10_000);
  });
});
