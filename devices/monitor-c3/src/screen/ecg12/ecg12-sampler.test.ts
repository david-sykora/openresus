import { describe, expect, it } from "vitest";

import { ECG_LEADS } from "@openresus/waveforms";

import { countingPreview, historyOf, previewOf } from "./ecg12-history-rig.test-support.js";
import {
  ECG12_FILTER_40HZ_SAMPLES,
  averagedSamples,
  createPreviewSampler,
  filterLag,
  inPeriods,
} from "./ecg12-sampler.js";
import { ECG12_STEP_MS, createPreviewSource } from "./ecg12-source.js";

describe("the 40 Hz drawing", () => {
  it("OQ-846 averages 3 samples at the cell rate: round(0.443 x 250 / 40) with a trailing lag of 2", () => {
    expect(ECG12_FILTER_40HZ_SAMPLES).toBe(3);
    expect(filterLag(40)).toBe(2);
    expect(filterLag(150)).toBe(0);
  });

  it("OQ-846 averages only the samples that exist at the start: the first sample is itself, the second the mean of two", () => {
    const raw = Float32Array.from([3, 6, 9, 12, 15]);
    expect(averagedSamples(raw, 0, 2, 0, 5)).toEqual([3, 4.5, 6, 9, 12]);
  });

  it("OQ-846 starts the average at the first valid sample and gives 0 before it", () => {
    const raw = Float32Array.from([100, 100, 100, 6, 9, 12]);
    expect(averagedSamples(raw, 3, 2, 0, 6)).toEqual([0, 0, 0, 6, 7.5, 9]);
  });

  it("OQ-846 gives the same sample whatever range asks for it", () => {
    const raw = Float32Array.from([1, 4, 2, 8, 5, 7, 3]);
    const whole = averagedSamples(raw, 0, 2, 0, 7);
    expect(averagedSamples(raw, 0, 2, 3, 2)).toEqual(whole.slice(3, 5));
  });

  it("OQ-846 draws a lead through the average of the 150 Hz samples while the low pass is 40 Hz", () => {
    const device = historyOf(0);
    const source = createPreviewSource(previewOf(device));
    const first = 6000 / ECG12_STEP_MS;
    const wide = createPreviewSampler(source, "V2", 150)((first - 2) * ECG12_STEP_MS, 62);
    const narrow = createPreviewSampler(source, "V2", 40)(first * ECG12_STEP_MS, 60);
    const expected = averagedSamples(Float32Array.from(wide), 0, 2, 2, 60);
    narrow.forEach((value, index) => {
      expect(Math.abs(value - (expected.at(index) ?? Number.NaN))).toBeLessThan(1e-6);
    });
  });

  it("OQ-846 reads the two samples before a request from the same shared range", () => {
    const counting = countingPreview(historyOf(0));
    const source = createPreviewSource(counting);
    createPreviewSampler(source, "II", 40)(8000, 5);
    expect(counting.freezes).toEqual([8000 - 2 * ECG12_STEP_MS]);
  });
});

describe("the periods without signal", () => {
  it("C3-L12-019 holds the start of a period and not its end", () => {
    const periods = [{ fromMs: 1000, toMs: 2000 }];
    expect(inPeriods(periods, 999)).toBe(false);
    expect(inPeriods(periods, 1000)).toBe(true);
    expect(inPeriods(periods, 1999)).toBe(true);
    expect(inPeriods(periods, 2000)).toBe(false);
  });

  it("C3-L12-012 has a sampler for each of the twelve leads of the order of ECG_LEADS", () => {
    const source = createPreviewSource(previewOf(historyOf(0)));
    const second = ECG_LEADS.map((lead) =>
      createPreviewSampler(source, lead, 150)(6000, 50).reduce((a, b) => a + Math.abs(b), 0),
    );
    expect(second.every((sum) => sum > 0)).toBe(true);
    expect(new Set(second).size).toBe(12);
  });
});
