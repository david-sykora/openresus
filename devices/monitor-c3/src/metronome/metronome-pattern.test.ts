import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { profileWith } from "../machine/harness.test-support.js";
import { modeLogText, stopLogText } from "./metronome-log.js";
import { METRONOME_MODES } from "./metronome-model.js";
import {
  actionFieldsOf,
  compressionPeriodMs,
  compressionRateOf,
  cycleLengthOf,
  isHighCompression,
  modeTextOf,
  patientOf,
  ventilationMsOf,
} from "./metronome-pattern.js";

describe("the patterns of the five modes", () => {
  it("C3-CPR-001 names the five modes and their patient and cycle", () => {
    expect(
      METRONOME_MODES.map((mode) => [mode, patientOf(mode), cycleLengthOf(mode), modeTextOf(mode)]),
    ).toEqual([
      ["adult30to2", "adult", 30, "30:2"],
      ["adultContinuous", "adult", undefined, "cont."],
      ["child30to2", "child", 30, "30:2"],
      ["child15to2", "child", 15, "15:2"],
      ["childContinuous", "child", undefined, "cont."],
    ]);
  });

  it("C3-CPR-008 makes the last five compressions of a 30:2 and of a 15:2 cycle high", () => {
    expect([25, 26, 30].map((n) => isHighCompression("adult30to2", n))).toEqual([
      false,
      true,
      true,
    ]);
    expect([10, 11, 15].map((n) => isHighCompression("child15to2", n))).toEqual([
      false,
      true,
      true,
    ]);
    expect(isHighCompression("child30to2", 1)).toBe(false);
  });

  it("C3-CPR-011 gives the continuous modes no high compression, however many sound", () => {
    expect(isHighCompression("adultContinuous", 1000)).toBe(false);
    expect(isHighCompression("childContinuous", 31)).toBe(false);
  });
});

describe("the rates and the ventilation times of the setup", () => {
  it("C3-CPR-007 C3-SET-100 C3-SET-102 uses the adult rate for adult modes and the child rate for child modes", () => {
    const setup = profileWith({
      metronome: { adultCompressionRatePerMin: 110, childCompressionRatePerMin: 120 },
    });
    expect(compressionRateOf("adult30to2", setup)).toBe(110);
    expect(compressionRateOf("adultContinuous", setup)).toBe(110);
    expect(compressionRateOf("child15to2", setup)).toBe(120);
    expect(compressionRateOf("childContinuous", setup)).toBe(120);
  });

  it("C3-CPR-007 C3-SET-100 spaces the tones 60 / rate s apart: 0.600 s at 100/min, at the ends of both ranges", () => {
    expect(compressionPeriodMs("adult30to2", monitorC3FactoryProfile)).toBe(600);
    const lowest = profileWith({ metronome: { adultCompressionRatePerMin: 80 } });
    expect(compressionPeriodMs("adult30to2", lowest)).toBe(750);
    const adultHighest = profileWith({ metronome: { adultCompressionRatePerMin: 120 } });
    expect(compressionPeriodMs("adultContinuous", adultHighest)).toBe(500);
    const childHighest = profileWith({ metronome: { childCompressionRatePerMin: 140 } });
    expect(compressionPeriodMs("childContinuous", childHighest)).toBe(429);
  });

  it("C3-CPR-008 C3-SET-101 C3-SET-103 C3-SET-112 reads the ventilation time of each ratio mode from its own setup field", () => {
    const setup = profileWith({
      metronome: {
        adultVentilation30to2S: 6,
        childVentilation30to2S: 5,
        childVentilation15to2S: 8,
      },
    });
    expect(ventilationMsOf("adult30to2", setup)).toBe(6000);
    expect(ventilationMsOf("child30to2", setup)).toBe(5000);
    expect(ventilationMsOf("child15to2", setup)).toBe(8000);
    expect(ventilationMsOf("adultContinuous", setup)).toBe(0);
    expect(ventilationMsOf("childContinuous", setup)).toBe(0);
  });

  it("C3-SET-101 C3-SET-103 has the factory ventilation time of 4 s", () => {
    expect(ventilationMsOf("adult30to2", monitorC3FactoryProfile)).toBe(4000);
    expect(ventilationMsOf("child15to2", monitorC3FactoryProfile)).toBe(4000);
  });
});

describe("the cprMetronome fields", () => {
  it("C3-CPR-020 states ratio and patient for the ratio modes", () => {
    expect(actionFieldsOf("adult30to2")).toEqual({ on: true, ratio: "30:2", patient: "adult" });
    expect(actionFieldsOf("child30to2")).toEqual({ on: true, ratio: "30:2", patient: "child" });
    expect(actionFieldsOf("child15to2")).toEqual({ on: true, ratio: "15:2", patient: "child" });
  });

  it("C3-CPR-020 states continuous and the patient, never a ratio, for the continuous modes", () => {
    expect(actionFieldsOf("adultContinuous")).toEqual({
      on: true,
      continuous: true,
      patient: "adult",
    });
    expect(actionFieldsOf("childContinuous")).toEqual({
      on: true,
      continuous: true,
      patient: "child",
    });
  });

  it("C3-CPR-020 states only on: false when the metronome stops", () => {
    expect(actionFieldsOf(undefined)).toEqual({ on: false });
  });
});

describe("the lines of the event log", () => {
  it("C3-CPR-019 OQ-798 writes the patient and the mode text", () => {
    expect(METRONOME_MODES.map(modeLogText)).toEqual([
      "Metronome adult 30:2",
      "Metronome adult cont.",
      "Metronome child 30:2",
      "Metronome child 15:2",
      "Metronome child cont.",
    ]);
  });

  it("C3-CPR-019 OQ-798 writes the patient of the last mode and off when it stops", () => {
    expect(stopLogText("adult30to2")).toBe("Metronome adult off");
    expect(stopLogText("childContinuous")).toBe("Metronome child off");
    expect(stopLogText("child15to2")).toBe("Metronome child off");
  });
});
