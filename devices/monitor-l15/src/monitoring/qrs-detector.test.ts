import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { PatientSnapshot } from "@openresus/protocol";
import { createBeatSchedule } from "@openresus/waveforms";
import type { PacingOverlay } from "@openresus/waveforms";

import { onsetsOf, sinusAt } from "../machine/pacer-rig.test-support.js";
import { patientWith } from "../screen/patient.test-support.js";
import { createQrsDetector } from "./qrs-detector.js";

import type { DetectedQrs } from "./qrs-detector.js";

interface Rig {
  readonly clock: FakeClock;
  readonly beats: number[];
  readonly dispose: () => void;
}

function rig(patient: () => PatientSnapshot | undefined, startMs = 12_000): Rig {
  const clock = createFakeClock(startMs);
  const beats: number[] = [];
  const detector = createQrsDetector({
    clock,
    patient,
    onQrs: (qrs) => beats.push(qrs.at),
  });
  return {
    clock,
    beats,
    dispose(): void {
      detector.dispose();
    },
  };
}

describe("L15-ECG-007 QRS detection from the beat schedule", () => {
  it("L15-ECG-007 reports every QRS of the rhythm once, at the time of its beat event", () => {
    const patient = patientWith();
    const { clock, beats } = rig(() => patient);
    clock.advanceBy(10_000);
    const expected = createBeatSchedule(patient.rhythm)
      .beatsBetween(12_000, 22_000)
      .filter((beat) => beat.qrsMs > 0)
      .map((beat) => beat.at);
    expect(beats).toEqual(expected);
    expect(beats.length).toBeGreaterThanOrEqual(12);
  });

  it("L15-ECG-007 L15-SYN-003 reports the duration of each QRS with its onset", () => {
    const patient = patientWith();
    const found: DetectedQrs[] = [];
    const clock = createFakeClock(12_000);
    const detector = createQrsDetector({
      clock,
      patient: () => patient,
      onQrs: (qrs) => found.push(qrs),
    });
    clock.advanceBy(5000);
    detector.dispose();
    const expected = createBeatSchedule(patient.rhythm)
      .beatsBetween(12_000, 17_000)
      .filter((beat) => beat.qrsMs > 0)
      .map((beat) => ({ at: beat.at, qrsMs: beat.qrsMs }));
    expect(found).toEqual(expected);
    expect(found.every((qrs) => qrs.qrsMs > 0)).toBe(true);
  });

  it("L15-ECG-007 gives the same beats whatever the size of the clock steps", () => {
    const patient = patientWith();
    const fine = rig(() => patient);
    fine.clock.advanceBy(7000);
    const coarse = rig(() => patient);
    for (let step = 0; step < 7; step += 1) {
      coarse.clock.advanceBy(1000);
    }
    expect(coarse.beats).toEqual(fine.beats);
  });

  it("L15-ECG-007 reports nothing before there is a patient and starts when one appears", () => {
    let patient: PatientSnapshot | undefined = undefined;
    const { clock, beats } = rig(() => patient);
    clock.advanceBy(5000);
    expect(beats).toEqual([]);
    patient = patientWith();
    clock.advanceBy(5000);
    expect(beats.length).toBeGreaterThan(3);
    expect(Math.min(...beats)).toBeGreaterThanOrEqual(17_000);
  });

  it("L15-ECG-007 stops when the detector is disposed", () => {
    const patient = patientWith();
    const { clock, beats, dispose } = rig(() => patient);
    clock.advanceBy(3000);
    const seen = beats.length;
    dispose();
    clock.advanceBy(10_000);
    expect(beats.length).toBe(seen);
  });

  it("L15-ECG-007 follows a rhythm that changes", () => {
    const first = patientWith();
    let current: PatientSnapshot = first;
    const { clock, beats } = rig(() => current);
    clock.advanceBy(4000);
    current = {
      ...first,
      rhythm: {
        ...first.rhythm,
        rateBpm: 120,
        startedAtMs: SessionTimeMsSchema.parse(16_000),
        seed: 77,
      },
    };
    clock.advanceBy(6000);
    const after = beats.filter((at) => at >= 16_000);
    expect(after.length).toBeGreaterThanOrEqual(11);
  });
});

describe("L15-PAC-014 detection on the sensing function with a pacing overlay", () => {
  const rhythm = sinusAt(60);
  const patient = patientWith({ rhythm });

  function senseWith(
    pacing: () => PacingOverlay | undefined,
    durationMs: number,
  ): readonly DetectedQrs[] {
    const found: DetectedQrs[] = [];
    const clock = createFakeClock(0);
    const detector = createQrsDetector({
      clock,
      patient: () => patient,
      pacing,
      onQrs: (qrs) => found.push(qrs),
    });
    clock.advanceBy(durationMs);
    detector.dispose();
    return found;
  }

  it("L15-PAC-014 without an overlay it reports every beat", () => {
    const withoutOption = senseWith(() => undefined, 5000);
    expect(withoutOption.map((qrs) => qrs.at)).toEqual(onsetsOf(rhythm, 0, 5000));
  });

  it("L15-PAC-014 reports the paced complex of a capturing pulse 40 ms after it, 160 ms wide", () => {
    const found = senseWith(
      () => ({
        pulseTimesMs: [2500],
        currentMa: 80,
        captureThresholdMa: 70,
        refractoryMs: 250,
        capturedPulseTimesMs: [2500],
      }),
      5000,
    );
    expect(found).toContainEqual({ at: 2540, qrsMs: 160 });
  });

  it("L15-PAC-014 does not report the intrinsic beat that a capturing pulse suppresses in the drawn ECG", () => {
    // Beats at 160 + 1000 k; the pulse at 1100 captures and suppresses the beat at 1160.
    const found = senseWith(
      () => ({
        pulseTimesMs: [1100],
        currentMa: 80,
        captureThresholdMa: 70,
        refractoryMs: 250,
        capturedPulseTimesMs: [1100],
      }),
      3000,
    );
    expect(found.map((qrs) => qrs.at)).not.toContain(1160);
    expect(found.map((qrs) => qrs.at)).toContain(1140);
    expect(found.map((qrs) => qrs.at)).toContain(2160);
  });

  it("L15-PAC-014 reports every beat when the pulses did not capture (the server says no capture)", () => {
    const found = senseWith(
      () => ({
        pulseTimesMs: [1100],
        currentMa: 80,
        captureThresholdMa: 70,
        refractoryMs: 250,
        capturedPulseTimesMs: [],
      }),
      3000,
    );
    expect(found.map((qrs) => qrs.at)).toEqual(onsetsOf(rhythm, 0, 3000));
  });
});
