import { describe, expect, it } from "vitest";

import { isTerminalInversion, rWaveDurationMs, tWaveShapeOf } from "./wave-shapes.test-support.js";

import type { LeadSignal } from "./lead-signal.test-support.js";

/**
 * Shapes of single waves for the preset tests: the T wave extremes with their times, the
 * terminal inversion, and the duration of the R wave.
 */

/** A hump of a test signal: where it peaks and how high. */
interface Hump {
  readonly atMs: number;
  readonly heightMv: number;
}

/** A lead at 1000 Hz from 0 ms: zero baseline and a hump of the given heights at the given times. */
function signalWith(humps: readonly Hump[]): LeadSignal {
  const samples = Array.from({ length: 700 }, (_, ms) =>
    humps.reduce(
      (sum, { atMs, heightMv }) => sum + heightMv * Math.exp(-(((ms - atMs) / 25) ** 2)),
      0,
    ),
  );
  return { samples, startMs: 0, sampleRateHz: 1000 };
}

const BEAT = { onsetMs: 100, qrsMs: 80 };

describe("T wave shape", () => {
  it("gives the positive and the negative extreme of the T window with their times", () => {
    const signal = signalWith([
      { atMs: 320, heightMv: 0.4 },
      { atMs: 480, heightMv: -0.3 },
    ]);

    const shape = tWaveShapeOf(signal, BEAT, 600);

    expect(shape.positiveMv).toBeCloseTo(0.4, 2);
    expect(shape.positiveAtMs).toBe(320);
    expect(shape.negativeMv).toBeCloseTo(-0.3, 2);
    expect(shape.negativeAtMs).toBe(480);
    expect(shape.afterPeakMv).toBeCloseTo(-0.3, 2);
    expect(isTerminalInversion(shape, 0.01)).toBe(true);
  });

  it("is not a terminal inversion when the negative part comes first, or a part is missing", () => {
    const negativeFirst = tWaveShapeOf(
      signalWith([
        { atMs: 320, heightMv: -0.3 },
        { atMs: 480, heightMv: 0.4 },
      ]),
      BEAT,
      600,
    );
    const positiveOnly = tWaveShapeOf(signalWith([{ atMs: 320, heightMv: 0.4 }]), BEAT, 600);

    expect(isTerminalInversion(negativeFirst, 0.01)).toBe(false);
    expect(isTerminalInversion(positiveOnly, 0.01)).toBe(false);
    expect(positiveOnly.negativeMv).toBeGreaterThan(-0.001);
    expect(positiveOnly.afterPeakMv).toBeGreaterThan(-0.001);
    expect(negativeFirst.afterPeakMv).toBeGreaterThan(-0.001);
  });

  it("requires the positive part to reach the minimum height", () => {
    const shape = tWaveShapeOf(
      signalWith([
        { atMs: 320, heightMv: 0.005 },
        { atMs: 480, heightMv: -0.3 },
      ]),
      BEAT,
      600,
    );

    expect(isTerminalInversion(shape, 0.01)).toBe(false);
    expect(isTerminalInversion(shape, 0.004)).toBe(true);
  });
});

describe("R wave duration", () => {
  const times = Array.from({ length: 8 }, (_, index) => index * 10);

  it("is the time above the baseline around the highest sample", () => {
    expect(
      rWaveDurationMs({ timesMs: times, values: [-0.1, 0.1, 0.4, 0.5, 0.2, -0.2, 0.1, -0.1] }),
    ).toBe(40);
  });

  it("counts a wave that starts at the first sample and one that runs to the last", () => {
    expect(
      rWaveDurationMs({ timesMs: times, values: [0.2, 0.5, 0.3, -0.1, -0.2, -0.1, -0.1, -0.1] }),
    ).toBe(30);
    expect(
      rWaveDurationMs({ timesMs: times, values: [-0.2, -0.1, 0.1, 0.3, 0.5, 0.4, 0.2, 0.1] }),
    ).toBe(50);
  });

  it("is 0 for a QRS that never rises above the baseline", () => {
    expect(rWaveDurationMs({ timesMs: times, values: Array.from({ length: 8 }, () => -0.1) })).toBe(
      0,
    );
  });
});
