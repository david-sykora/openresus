import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";
import type { PacingOverlay } from "@openresus/waveforms";

import { SINUS_60, REFUSED_RHYTHM, cabledPatient } from "./patient.test-support.js";
import { QRS_MAX_CATCH_UP_MS, QRS_SCAN_MS, beatsOf, createQrsDetector } from "./qrs-detector.js";

/** The patient a test hands to a detector, changed while the test runs. */
interface PatientHolder {
  patient: PatientSnapshot | undefined;
}

describe("MonitorD3 QRS detection", () => {
  it("D3-ECG-041 reports each QRS of the server rhythm once, with the time of its onset", () => {
    const clock = createFakeClock(0);
    const found: number[] = [];
    const detector = createQrsDetector({
      clock,
      patient: () => cabledPatient(),
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(10_000);
    detector.dispose();
    expect(found.length).toBeGreaterThanOrEqual(9);
    expect(found.length).toBeLessThanOrEqual(10);
    expect(new Set(found).size).toBe(found.length);
    for (const [index, at] of found.slice(1).entries()) {
      expect(at - (found.at(index) ?? at)).toBeGreaterThan(900);
      expect(at - (found.at(index) ?? at)).toBeLessThan(1100);
    }
  });

  it("D3-ECG-041 looks every 50 ms and not further back than 10 s after a jump of the clock", () => {
    expect(QRS_SCAN_MS).toBe(50);
    expect(QRS_MAX_CATCH_UP_MS).toBe(10_000);
    const clock = createFakeClock(0);
    const found: number[] = [];
    const detector = createQrsDetector({
      clock,
      patient: () => cabledPatient(),
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(60_000);
    detector.dispose();
    expect(found.every((at) => at <= 60_000)).toBe(true);
  });

  it("D3-ECG-041 reports nothing without a patient and nothing after it is stopped", () => {
    const clock = createFakeClock(0);
    const found: number[] = [];
    const source: PatientHolder = { patient: undefined };
    const detector = createQrsDetector({
      clock,
      patient: () => source.patient,
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(3000);
    expect(found).toEqual([]);
    source.patient = cabledPatient();
    clock.advanceBy(3000);
    const count = found.length;
    expect(count).toBeGreaterThan(0);
    detector.dispose();
    clock.advanceBy(3000);
    expect(found).toHaveLength(count);
  });

  it("D3-ECG-041 a rhythm that cannot be scheduled has no beats", () => {
    expect(beatsOf(REFUSED_RHYTHM)(0, 10_000)).toEqual([]);
    expect(beatsOf(SINUS_60)(0, 10_000).length).toBeGreaterThan(8);
  });

  it("D3-ECG-041 OQ-2430 the input stays open for a pacing overlay of the waveform engine: it is asked at every scan", () => {
    const clock = createFakeClock(0);
    let asked = 0;
    const pacing = (): PacingOverlay | undefined => {
      asked += 1;
      return undefined;
    };
    const detector = createQrsDetector({
      clock,
      patient: () => cabledPatient(),
      onQrs: () => undefined,
      pacing,
    });
    clock.advanceBy(500);
    detector.dispose();
    expect(asked).toBeGreaterThanOrEqual(9);
  });
});
