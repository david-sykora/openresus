import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import {
  PLETH_SWEEPS,
  SENSITIVITIES,
  averagingMsOf,
  initialSpo2Settings,
} from "./spo2-settings.js";

describe("MonitorD3 SpO2 settings", () => {
  it("D3-SPO-003 the averaging time is 7 s for High, 9 s for Med and 11 s for Low", () => {
    expect(averagingMsOf("high")).toBe(7000);
    expect(averagingMsOf("med")).toBe(9000);
    expect(averagingMsOf("low")).toBe(11_000);
  });

  it("D3-SPO-010 D3-SPO-021 the lists are the pleth sweeps 12.5 and 25 mm/s and the sensitivities High, Med, Low", () => {
    expect(PLETH_SWEEPS).toEqual([12.5, 25]);
    expect(SENSITIVITIES).toEqual(["high", "med", "low"]);
  });

  it("D3-SET-130 D3-SET-131 D3-SET-132 the factory profile starts the pleth at 25 mm/s, Med and NIBP Simul off", () => {
    expect(initialSpo2Settings(monitorD3FactoryProfile)).toEqual({
      sweepMmPerS: 25,
      sensitivity: "med",
      nibpSimul: false,
    });
  });

  it("D3-SET-130 D3-SET-131 D3-SET-132 a non-factory profile starts every setting with its own value", () => {
    const profile = {
      ...monitorD3FactoryProfile,
      spo2: { sweepMmPerS: 12.5, sensitivity: "low", nibpSimul: true },
    } as const;
    expect(initialSpo2Settings(profile)).toEqual({
      sweepMmPerS: 12.5,
      sensitivity: "low",
      nibpSimul: true,
    });
  });
});
