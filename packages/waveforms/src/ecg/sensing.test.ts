import { describe, expect, it } from "vitest";

import { planPacingForWindow } from "./pacing-window.js";
import { PACED_QRS_MS, PACED_QRS_ONSET_MS } from "./pacing.js";
import {
  REFRACTORY_AT_FASTEST_MS,
  REFRACTORY_AT_SLOWEST_MS,
  refractoryMsForRate,
} from "./refractory.js";
import { sensedFromPlan, sensedQrsBetween } from "./sensing.js";

import type { PacingOverlay } from "./ecg-overlays.js";
import type { IntrinsicBeatsBetween, IntrinsicQrs } from "./sensing.js";

const QRS_MS = 90;

/** A rhythm of regular beats: one QRS every `periodMs` from `firstMs`, 90 ms wide. */
function regularBeats(periodMs: number, firstMs = 0): IntrinsicBeatsBetween {
  return (fromMs, toMs) => {
    const beats: IntrinsicQrs[] = [];
    const start = Math.max(0, Math.ceil((fromMs - firstMs) / periodMs));
    for (let index = start; firstMs + index * periodMs < toMs; index += 1) {
      beats.push({ atMs: firstMs + index * periodMs, qrsMs: QRS_MS });
    }
    return beats;
  };
}

const NO_BEATS: IntrinsicBeatsBetween = () => [];

function pacing(overrides: Partial<PacingOverlay>): PacingOverlay {
  return {
    pulseTimesMs: [],
    currentMa: 80,
    captureThresholdMa: 70,
    refractoryMs: 250,
    ...overrides,
  };
}

function sensedTimes(
  beatsBetween: IntrinsicBeatsBetween,
  overlay: PacingOverlay | undefined,
  fromMs = 0,
  toMs = 10_000,
): readonly number[] {
  return sensedQrsBetween({ fromMs, toMs, pacing: overlay, beatsBetween }).map((qrs) => qrs.atMs);
}

describe("L15-PAC-004 OQ-072 refractory period by rate", () => {
  it("L15-PAC-004 OQ-072 is 270 ms at 40 PPM and 180 ms at 170 PPM", () => {
    expect(refractoryMsForRate(40)).toBe(REFRACTORY_AT_SLOWEST_MS);
    expect(refractoryMsForRate(170)).toBe(REFRACTORY_AT_FASTEST_MS);
    expect(REFRACTORY_AT_SLOWEST_MS).toBe(270);
    expect(REFRACTORY_AT_FASTEST_MS).toBe(180);
  });

  it("L15-PAC-004 OQ-072 is linear between the ends and rounded to whole milliseconds", () => {
    expect(refractoryMsForRate(105)).toBe(225);
    expect(refractoryMsForRate(60)).toBe(256);
    expect(refractoryMsForRate(41)).toBe(269);
    expect(refractoryMsForRate(169)).toBe(181);
  });

  it("L15-PAC-004 OQ-072 clamps outside the range: PAUSE rates below 40 and rates above 170", () => {
    expect(refractoryMsForRate(15)).toBe(270);
    expect(refractoryMsForRate(10)).toBe(270);
    expect(refractoryMsForRate(39)).toBe(270);
    expect(refractoryMsForRate(171)).toBe(180);
    expect(refractoryMsForRate(400)).toBe(180);
  });

  it("L15-PAC-004 OQ-072 never rises with the rate", () => {
    let previous = Number.POSITIVE_INFINITY;
    for (let rate = 10; rate <= 200; rate += 1) {
      const refractory = refractoryMsForRate(rate);
      expect(refractory).toBeLessThanOrEqual(previous);
      previous = refractory;
    }
  });
});

describe("L15-PAC-014 OQ-330 sensing without pacing", () => {
  it("OQ-330 senses every QRS of the rhythm and no beat without a QRS", () => {
    const beats: IntrinsicBeatsBetween = () => [
      { atMs: 100, qrsMs: 90 },
      { atMs: 700, qrsMs: 0 },
      { atMs: 1100, qrsMs: 90 },
    ];
    expect(
      sensedQrsBetween({ fromMs: 0, toMs: 2000, pacing: undefined, beatsBetween: beats }),
    ).toEqual([
      { atMs: 100, qrsMs: 90, paced: false },
      { atMs: 1100, qrsMs: 90, paced: false },
    ]);
  });

  it("OQ-330 senses no amplitude threshold: a beat is sensed whatever its size, only its time counts", () => {
    expect(sensedTimes(regularBeats(1000, 50), undefined, 0, 3000)).toEqual([50, 1050, 2050]);
  });

  it("a pacing overlay with no pulses changes nothing", () => {
    expect(sensedTimes(regularBeats(1000), pacing({ pulseTimesMs: [] }))).toEqual(
      sensedTimes(regularBeats(1000), undefined),
    );
  });

  it("a period without beats senses nothing", () => {
    expect(sensedTimes(NO_BEATS, undefined)).toEqual([]);
  });
});

describe("L15-PAC-014 sensing table", () => {
  it("asystole with capture: only the paced complexes are sensed, 40 ms after each pulse, 160 ms wide", () => {
    const sensed = sensedQrsBetween({
      fromMs: 0,
      toMs: 5000,
      pacing: pacing({ pulseTimesMs: [1000, 2000, 3000] }),
      beatsBetween: NO_BEATS,
    });
    expect(sensed).toEqual([
      { atMs: 1000 + PACED_QRS_ONSET_MS, qrsMs: PACED_QRS_MS, paced: true },
      { atMs: 2000 + PACED_QRS_ONSET_MS, qrsMs: PACED_QRS_MS, paced: true },
      { atMs: 3000 + PACED_QRS_ONSET_MS, qrsMs: PACED_QRS_MS, paced: true },
    ]);
    expect(PACED_QRS_ONSET_MS).toBe(40);
  });

  it("asystole below the capture threshold: the pulses are not sensed, there is nothing to sense", () => {
    expect(
      sensedTimes(NO_BEATS, pacing({ pulseTimesMs: [1000, 2000], currentMa: 40 }), 0, 5000),
    ).toEqual([]);
  });

  it("bradycardia with capture: the intrinsic beat in the refractory period after a pulse is not sensed, the paced complex is", () => {
    // Intrinsic beats at 1100 (100 ms after the pulse) and 2600; the pulses at 1000 and 2000 capture.
    const beats: IntrinsicBeatsBetween = (fromMs, toMs) =>
      [1100, 2600]
        .filter((at) => at >= fromMs && at < toMs)
        .map((atMs) => ({ atMs, qrsMs: QRS_MS }));
    const sensed = sensedQrsBetween({
      fromMs: 0,
      toMs: 5000,
      pacing: pacing({ pulseTimesMs: [1000, 2000] }),
      beatsBetween: beats,
    });
    expect(sensed.map((qrs) => [qrs.atMs, qrs.paced])).toEqual([
      [1040, true],
      [2040, true],
      [2600, false],
    ]);
  });

  it("a beat just outside the refractory period of a capturing pulse is sensed", () => {
    const beats: IntrinsicBeatsBetween = (fromMs, toMs) =>
      [1249, 1250]
        .filter((at) => at >= fromMs && at < toMs)
        .map((atMs) => ({ atMs, qrsMs: QRS_MS }));
    const sensed = sensedQrsBetween({
      fromMs: 0,
      toMs: 3000,
      pacing: pacing({ pulseTimesMs: [1000], refractoryMs: 250 }),
      beatsBetween: beats,
    });
    // 1249 is inside the 250 ms after the pulse (suppressed), 1250 is the first sensed beat.
    expect(sensed.map((qrs) => qrs.atMs)).toEqual([1040, 1250]);
  });

  it("intrinsic rhythm faster than the set rate: the server says no capture, every intrinsic beat is sensed and no paced complex appears", () => {
    // Intrinsic 100 per minute, pulses at 60 per minute with 80 mA but pacingCaptured false at delivery.
    const overlay = pacing({
      pulseTimesMs: [2000, 3000, 4000],
      capturedPulseTimesMs: [],
    });
    const sensed = sensedQrsBetween({
      fromMs: 0,
      toMs: 6000,
      pacing: overlay,
      beatsBetween: regularBeats(600),
    });
    expect(sensed.every((qrs) => !qrs.paced)).toBe(true);
    expect(sensed.map((qrs) => qrs.atMs)).toEqual(
      sensedTimes(regularBeats(600), undefined, 0, 6000),
    );
  });

  it("intrinsic rhythm faster than the set rate in demand: no pulse is delivered, so every intrinsic beat is sensed", () => {
    expect(sensedTimes(regularBeats(600), pacing({ pulseTimesMs: [] }), 0, 6000)).toHaveLength(10);
  });

  it("competition in non-demand: a pulse right after an intrinsic QRS finds the heart refractory, so nothing is suppressed or paced", () => {
    // Intrinsic beat at 1000; a non-demand pulse at 1100 (100 ms later) is inside the refractory period.
    const beats: IntrinsicBeatsBetween = (fromMs, toMs) =>
      [1000, 2000]
        .filter((at) => at >= fromMs && at < toMs)
        .map((atMs) => ({ atMs, qrsMs: QRS_MS }));
    const sensed = sensedQrsBetween({
      fromMs: 0,
      toMs: 3000,
      pacing: pacing({ pulseTimesMs: [1100] }),
      beatsBetween: beats,
    });
    expect(sensed.map((qrs) => [qrs.atMs, qrs.paced])).toEqual([
      [1000, false],
      [2000, false],
    ]);
  });

  it("competition in non-demand: a pulse far from the intrinsic beats captures and takes over the beat that follows it closely", () => {
    // Intrinsic every 800 ms from 0; the pulse at 500 captures, the beat at 800 is 300 ms later and survives, 1600 too.
    const sensed = sensedQrsBetween({
      fromMs: 0,
      toMs: 2000,
      pacing: pacing({ pulseTimesMs: [500] }),
      beatsBetween: regularBeats(800),
    });
    expect(sensed.map((qrs) => [qrs.atMs, qrs.paced])).toEqual([
      [0, false],
      [540, true],
      [800, false],
      [1600, false],
    ]);
  });

  it("captures only the pulses that were recorded as capturing at delivery", () => {
    const overlay = pacing({
      pulseTimesMs: [1000, 2000, 3000],
      capturedPulseTimesMs: [1000, 3000],
      currentMa: 10,
    });
    expect(sensedTimes(NO_BEATS, overlay, 0, 5000)).toEqual([1040, 3040]);
  });

  it("a redraw never changes a past pulse: the current and the threshold do not decide when the list is given", () => {
    const withList = pacing({
      pulseTimesMs: [1000],
      capturedPulseTimesMs: [1000],
      currentMa: 0,
      captureThresholdMa: 200,
    });
    expect(sensedTimes(NO_BEATS, withList, 0, 3000)).toEqual([1040]);
    const withoutList = pacing({ pulseTimesMs: [1000], currentMa: 0, captureThresholdMa: 200 });
    expect(sensedTimes(NO_BEATS, withoutList, 0, 3000)).toEqual([]);
  });

  it("gives the same complexes whether asked at once or in two periods", () => {
    const overlay = pacing({ pulseTimesMs: [600, 1400, 2200, 3000, 3800] });
    const beats = regularBeats(1700, 100);
    const whole = sensedQrsBetween({ fromMs: 0, toMs: 5000, pacing: overlay, beatsBetween: beats });
    const first = sensedQrsBetween({ fromMs: 0, toMs: 2500, pacing: overlay, beatsBetween: beats });
    const second = sensedQrsBetween({
      fromMs: 2500,
      toMs: 5000,
      pacing: overlay,
      beatsBetween: beats,
    });
    expect([...first, ...second]).toEqual(whole);
  });

  it("senses from the same plan the drawing uses: the sensed complexes are the plan's paced complexes and the beats it does not suppress", () => {
    const overlay = pacing({ pulseTimesMs: [500, 1300, 2100, 2900] });
    const beats = regularBeats(900, 200);
    const window = { fromMs: 0, toMs: 4000 };
    const plan = planPacingForWindow(overlay, window, (fromMs, toMs) =>
      beats(fromMs, toMs).map((beat) => beat.atMs),
    );
    const viaPlan = sensedFromPlan(plan, beats(window.fromMs, window.toMs), window);
    expect(sensedQrsBetween({ ...window, pacing: overlay, beatsBetween: beats })).toEqual(viaPlan);
    expect(viaPlan.filter((qrs) => qrs.paced).map((qrs) => qrs.atMs)).toEqual(
      plan.complexes.map((complex) => complex.atMs),
    );
  });

  it("lists an intrinsic and a paced complex at the same time with the intrinsic one first", () => {
    const plan = {
      pulseTimesMs: [960],
      complexes: [{ atMs: 1000, intervalMs: 1000 }],
      suppressed: [],
      missedPulseTimesMs: [],
    };
    const sensed = sensedFromPlan(plan, [{ atMs: 1000, qrsMs: 90 }], { fromMs: 0, toMs: 2000 });
    expect(sensed.map((qrs) => qrs.paced)).toEqual([false, true]);
  });

  it("leaves out a paced complex that lies outside the period", () => {
    const sensed = sensedQrsBetween({
      fromMs: 1100,
      toMs: 5000,
      pacing: pacing({ pulseTimesMs: [1000, 2000] }),
      beatsBetween: NO_BEATS,
    });
    expect(sensed.map((qrs) => qrs.atMs)).toEqual([2040]);
  });
});
