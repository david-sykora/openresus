import { describe, expect, it } from "vitest";

import {
  autoFactorFor,
  calibrationAt,
  gainFactorOf,
  pickAutoGain,
  rhythmKeyOf,
} from "./ecg-gain.js";
import { ASYSTOLE, REFUSED_RHYTHM, cabledPatient, patientWith } from "./patient.test-support.js";

describe("MonitorD3 ECG gain", () => {
  it.each([
    ["x0.25", 0.25],
    ["x0.5", 0.5],
    ["x1", 1],
    ["x2", 2],
    ["x4", 4],
  ] as const)(
    "D3-ECG-021 the gain %s has the factor %f and 52.5 px per mV times it",
    (gain, factor) => {
      expect(gainFactorOf(gain, undefined)).toBe(factor);
    },
  );

  it("D3-ECG-021 the px per mV of the gains are 13.1, 26.25, 52.5, 105 and 210", () => {
    const px = (["x0.25", "x0.5", "x1", "x2", "x4"] as const).map(
      (gain) => 52.5 * gainFactorOf(gain, undefined),
    );
    expect(px).toEqual([13.125, 26.25, 52.5, 105, 210]);
  });

  it("D3-ECG-024 OQ-2427 Auto uses the factor it picked and X 1 before its first evaluation", () => {
    expect(gainFactorOf("auto", undefined)).toBe(1);
    expect(gainFactorOf("auto", { key: "k", factor: 2 })).toBe(2);
    expect(gainFactorOf("x4", { key: "k", factor: 2 })).toBe(4);
  });

  it("D3-ECG-025 OQ-2427 the calibration bar is 1 mV at the gain in use with 1mV; at X 4 it is 0.5 mV, 105 px", () => {
    expect(calibrationAt(0.25)).toEqual({ heightPx: 13.125, halfMv: false });
    expect(calibrationAt(1)).toEqual({ heightPx: 52.5, halfMv: false });
    expect(calibrationAt(2)).toEqual({ heightPx: 105, halfMv: false });
    expect(calibrationAt(4)).toEqual({ heightPx: 105, halfMv: true });
  });
});

describe("MonitorD3 Auto gain", () => {
  it("D3-ECG-024 OQ-2427 the largest fixed gain at which the QRS fits into 50 % of the row height: 1 mV in a 129 px row", () => {
    expect(autoFactorFor(1, 129)).toBe(1);
    expect(autoFactorFor(0.5, 129)).toBe(2);
    expect(autoFactorFor(0.25, 129)).toBe(4);
  });

  it("D3-ECG-024 the fit is inclusive at 50 % and X 0.25 is the smallest gain: 2.45 mV fits at X 0.25 when nothing larger does", () => {
    expect(autoFactorFor(64.5 / 52.5, 129)).toBe(1);
    expect(autoFactorFor((64.5 + 0.1) / 52.5, 129)).toBe(0.5);
    expect(autoFactorFor(100, 129)).toBe(0.25);
  });

  it("D3-ECG-024 a smaller row picks a smaller gain for the same QRS", () => {
    expect(autoFactorFor(1, 93)).toBe(0.5);
    expect(autoFactorFor(1, 211)).toBe(2);
  });

  it("D3-ECG-024 the evaluation reads the QRS of the shown lead from the waveform engine: sinus rhythm at 1 mV gives a gain, no patient or no lead gives X 1", () => {
    const patient = cabledPatient();
    const picked = pickAutoGain(patient, "II", 129, 0);
    expect(picked.factor).toBeGreaterThan(0);
    expect(picked.key).toContain("II");
    expect(pickAutoGain(undefined, "II", 129, 0).factor).toBe(1);
    expect(pickAutoGain(patient, undefined, 129, 0).factor).toBe(1);
  });

  it("D3-ECG-024 a rhythm without amplitude (asystole) and a rhythm the engine refuses keep X 1", () => {
    expect(pickAutoGain(patientWith({ rhythm: ASYSTOLE }), "II", 129, 0).factor).toBeGreaterThan(0);
    expect(pickAutoGain(patientWith({ rhythm: REFUSED_RHYTHM }), "II", 129, 0).factor).toBe(1);
  });

  it("D3-ECG-024 Auto is evaluated again at each lead change, rhythm change and row height: the key changes with each", () => {
    const patient = cabledPatient();
    const base = pickAutoGain(patient, "II", 129, 0).key;
    expect(pickAutoGain(patient, "III", 129, 0).key).not.toBe(base);
    expect(pickAutoGain(patient, "II", 93, 0).key).not.toBe(base);
    expect(pickAutoGain(cabledPatient({ rhythm: ASYSTOLE }), "II", 129, 0).key).not.toBe(base);
    expect(rhythmKeyOf(patient)).toBe(rhythmKeyOf(cabledPatient()));
    expect(rhythmKeyOf(undefined)).toBe("");
  });
});
