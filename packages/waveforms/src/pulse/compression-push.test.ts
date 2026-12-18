import { describe, expect, it } from "vitest";

import {
  CPR_AMPLITUDE_SPREAD,
  compressionSize,
  createCompressionRng,
  createCprArtefact,
} from "../ecg/overlay-signals.js";
import { compressionPush, createCompressionTrain } from "./compression-push.js";
import { SEED } from "./pulse-fixtures.test-support.js";

const PERIOD_MS = 60_000 / 120;

describe("compression pulses", () => {
  it("shapes a compression as one unipolar push that peaks at 1", () => {
    const values = Array.from({ length: 1000 }, (_, step) => compressionPush(step / 1000));

    expect(Math.max(...values)).toBeCloseTo(1, 3);
    expect(Math.min(...values)).toBe(0);
    expect(values.at(0)).toBeCloseTo(0, 6);
    expect(values.filter((value) => value > 0).length).toBeLessThan(600);
  });

  it("starts compression n at n times the period, like the ECG artefact", () => {
    const train = createCompressionTrain(SEED, { rateCpm: 120, quality: 1 });
    const artefact = createCprArtefact(createCompressionRng(SEED), { rateCpm: 120, quality: 1 });

    for (const index of [0, 3, 40]) {
      const startMs = index * PERIOD_MS;
      const positive = (offsetMs: number): number => artefact.valueAt(startMs + offsetMs);
      const push = (offsetMs: number): number => train.valueAt(startMs + offsetMs);

      expect(push(0)).toBeCloseTo(0, 6);
      expect(positive(0)).toBeCloseTo(0, 6);
      // The push of the pulse is the positive lobe of the artefact: both are above 0 together.
      expect(push(0.1 * PERIOD_MS) > 0).toBe(positive(0.1 * PERIOD_MS) > 0);
      expect(push(0.8 * PERIOD_MS)).toBe(0);
    }
  });

  it("gives every compression the size the ECG gives it", () => {
    const train = createCompressionTrain(SEED, { rateCpm: 120, quality: 1 });
    const rng = createCompressionRng(SEED);

    for (const index of [0, 1, 2, 77]) {
      const peak = Math.max(
        ...Array.from({ length: 500 }, (_, step) =>
          train.valueAt(index * PERIOD_MS + (step / 500) * PERIOD_MS),
        ),
      );

      expect(peak).toBeCloseTo(compressionSize(rng, index), 2);
      expect(Math.abs(peak - 1)).toBeLessThanOrEqual(CPR_AMPLITUDE_SPREAD + 1e-9);
    }
  });

  it("scales the pulses with the quality and is flat at quality 0", () => {
    const full = createCompressionTrain(SEED, { rateCpm: 110, quality: 1 });
    const half = createCompressionTrain(SEED, { rateCpm: 110, quality: 0.5 });
    const none = createCompressionTrain(SEED, { rateCpm: 110, quality: 0 });

    expect(half.valueAt(150)).toBeCloseTo(full.valueAt(150) / 2, 9);
    expect(none.valueAt(150)).toBe(0);
  });
});
