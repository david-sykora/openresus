import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import {
  APNEA_TIMES,
  CO2_SCALES_KPA,
  CO2_SCALES_MMHG,
  CO2_SWEEPS,
  co2ValueText,
  initialCo2Settings,
  scaleMmHgOf,
  scalesOf,
} from "./co2-settings.js";

const KPA_PROFILE = {
  ...monitorD3FactoryProfile,
  co2: {
    unit: "kPa",
    sweepMmPerS: 25,
    scaleMmHg: 80,
    scaleKpa: 2.5,
    apneaTimeS: 35,
    waveType: "fill",
  },
} as const;

describe("MonitorD3 CO2 settings", () => {
  it("D3-CO2-011 the scale lists are 15 to 80 mmHg and 2.0 to 10.0 kPa", () => {
    expect(scalesOf("mmHg")).toEqual([15, 20, 25, 40, 50, 60, 80]);
    expect(scalesOf("kPa")).toEqual([2, 2.5, 3.5, 5, 7, 8, 10]);
    expect(CO2_SCALES_MMHG).toHaveLength(7);
    expect(CO2_SCALES_KPA).toHaveLength(7);
  });

  it("D3-CO2-010 D3-CO2-016 the capnogram sweeps are 6.25, 12.5 and 25 mm/s and the apnea times 10 s to 40 s in steps of 5 s", () => {
    expect(CO2_SWEEPS).toEqual([6.25, 12.5, 25]);
    expect(APNEA_TIMES).toEqual([10, 15, 20, 25, 30, 35, 40]);
  });

  it("D3-CO2-004 D3-SET-150 mmHg values are integers and kPa values have one decimal (kPa = mmHg x 0.1333)", () => {
    expect(co2ValueText(38, "mmHg")).toBe("38");
    expect(co2ValueText(37.6, "mmHg")).toBe("38");
    expect(co2ValueText(38, "kPa")).toBe("5.1");
    expect(co2ValueText(32, "kPa")).toBe("4.3");
    expect(co2ValueText(0, "kPa")).toBe("0.0");
    expect(co2ValueText(100, "kPa")).toBe("13.3");
  });

  it("D3-CO2-004 kPa has one decimal of the converted value: 37.5 to 37.8 mmHg show 5.0 and 37.9 mmHg shows 5.1", () => {
    expect(co2ValueText(37.5, "kPa")).toBe("5.0");
    expect(co2ValueText(37.6, "kPa")).toBe("5.0");
    expect(co2ValueText(37.7, "kPa")).toBe("5.0");
    expect(co2ValueText(37.8, "kPa")).toBe("5.0");
    expect(co2ValueText(37.9, "kPa")).toBe("5.1");
  });

  it("D3-CO2-008 the scale top in mmHg is the scale of the unit: 50 mmHg, and 7.0 kPa is 52.5 mmHg", () => {
    expect(scaleMmHgOf(50, "mmHg")).toBe(50);
    expect(scaleMmHgOf(7, "kPa")).toBeCloseTo(52.51, 2);
  });

  it("D3-SET-151 D3-SET-152 D3-SET-154 D3-SET-155 the factory profile starts the capnogram at 6.25 mm/s, scale 50, apnea time 20 s, Draw and Measure", () => {
    expect(initialCo2Settings(monitorD3FactoryProfile)).toEqual({
      sweepMmPerS: 6.25,
      scale: 50,
      apneaTimeS: 20,
      waveType: "draw",
      operatingMode: "measure",
    });
  });

  it("D3-SET-150 D3-SET-151 D3-SET-153 D3-SET-154 D3-SET-155 a kPa profile starts with the kPa scale and its own sweep, apnea time and wave type", () => {
    expect(initialCo2Settings(KPA_PROFILE)).toEqual({
      sweepMmPerS: 25,
      scale: 2.5,
      apneaTimeS: 35,
      waveType: "fill",
      operatingMode: "measure",
    });
  });
});
