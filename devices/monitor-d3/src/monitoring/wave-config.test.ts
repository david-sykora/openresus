import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { waveChoicesOf, wavesOf } from "./wave-config.js";

type Display = MonitorD3SetupProfile["display"];

/** The display group of the factory profile with the wave fields of a test. */
function displayWith(waves: Partial<Display>): Display {
  return { ...monitorD3FactoryProfile.display, ...waves };
}

describe("MonitorD3 waveform configuration of the Monitor rows", () => {
  it("D3-ECG-241 D3-CO2-021 the choices are Pleth and CO2 with 3-Lead and ECG2, Pleth and CO2 with 5-Lead; Resp is never a choice", () => {
    expect(waveChoicesOf("threeLead")).toEqual(["pleth", "co2"]);
    expect(waveChoicesOf("fiveLead")).toEqual(["ecg2", "pleth", "co2"]);
  });

  it("D3-ECG-240 D3-SET-160 D3-SET-161 the factory 3-Lead rows are Pleth on wave 2 and CO2 on wave 3", () => {
    expect(wavesOf(monitorD3FactoryProfile.display, "threeLead")).toEqual({
      wave2: "pleth",
      wave3: "co2",
    });
  });

  it("D3-ECG-240 D3-SET-162 D3-SET-163 the factory 5-Lead rows are ECG2 on wave 2 and Pleth on wave 3", () => {
    expect(wavesOf(monitorD3FactoryProfile.display, "fiveLead")).toEqual({
      wave2: "ecg2",
      wave3: "pleth",
    });
  });

  it.each([
    ["pleth", "co2"],
    ["co2", "pleth"],
  ] as const)(
    "D3-ECG-240 D3-SET-160 D3-SET-161 the 3-Lead fields %s and %s give those rows, the 5-Lead fields do not matter",
    (wave2, wave3) => {
      const display = displayWith({ wave2ThreeLead: wave2, wave3ThreeLead: wave3 });
      expect(wavesOf(display, "threeLead")).toEqual({ wave2, wave3 });
      expect(wavesOf(display, "fiveLead")).toEqual({ wave2: "ecg2", wave3: "pleth" });
    },
  );

  it.each([
    ["ecg2", "pleth"],
    ["ecg2", "co2"],
    ["pleth", "ecg2"],
    ["pleth", "co2"],
    ["co2", "ecg2"],
    ["co2", "pleth"],
  ] as const)(
    "D3-ECG-240 D3-SET-162 D3-SET-163 the 5-Lead fields %s and %s give those rows",
    (wave2, wave3) => {
      const display = displayWith({ wave2FiveLead: wave2, wave3FiveLead: wave3 });
      expect(wavesOf(display, "fiveLead")).toEqual({ wave2, wave3 });
      expect(wavesOf(display, "threeLead")).toEqual({ wave2: "pleth", wave3: "co2" });
    },
  );

  it.each(["ecg2", "pleth", "co2"] as const)(
    "D3-ECG-242 OQ-2187 wave 3 naming the same waveform as wave 2 (%s) leaves the wave 3 row empty",
    (wave) => {
      expect(
        wavesOf(displayWith({ wave2FiveLead: wave, wave3FiveLead: wave }), "fiveLead"),
      ).toEqual({ wave2: wave, wave3: "empty" });
    },
  );

  it("D3-ECG-242 a repeat in the 3-Lead fields leaves the wave 3 row empty and a repeat in the other set's fields does not", () => {
    const display = displayWith({ wave2ThreeLead: "co2", wave3ThreeLead: "co2" });
    expect(wavesOf(display, "threeLead")).toEqual({ wave2: "co2", wave3: "empty" });
    expect(wavesOf(display, "fiveLead")).toEqual({ wave2: "ecg2", wave3: "pleth" });
  });
});
