import { describe, expect, it } from "vitest";

import type { SweepSampler } from "@openresus/device-sdk/sweep";
import { TwelveLeadError, resampleSignal } from "@openresus/device-sdk/twelve-lead";
import { ECG_LEADS } from "@openresus/waveforms";

import { monitoredPatient } from "../../monitoring/fixtures.test-support.js";
import { ECG_RATE_HZ } from "../curve-samplers.js";
import {
  countingPreview,
  historyOf,
  observedHistory,
  previewOf,
} from "./ecg12-history-rig.test-support.js";
import { createPreviewSampler } from "./ecg12-sampler.js";
import { ECG12_STEP_MS, createPreviewSource } from "./ecg12-source.js";

/** The samples a cell draws in chunks of a varying size, as frames of different lengths ask for them. */
function drawnInChunks(sampler: SweepSampler, firstIndex: number, total: number): number[] {
  const out: number[] = [];
  const sizes = [1, 4, 5, 3, 17, 60];
  for (let index = firstIndex, step = 0; index < firstIndex + total; step += 1) {
    const size = Math.min(sizes[step % sizes.length] ?? 1, firstIndex + total - index);
    out.push(...sampler(index * ECG12_STEP_MS, size));
    index += size;
  }
  return out;
}

describe("the preview source", () => {
  it("C3-L12-018 gives the preview exactly what the record of the same window keeps: every lead within 1e-6 mV per sample of the cell rate", () => {
    const device = historyOf(0);
    const source = createPreviewSource(previewOf(device));
    const windowStartMs = 20_000;
    const count = 2500;
    const record = resampleSignal(device.history.freeze(windowStartMs), {
      t0Ms: windowStartMs,
      count,
      sampleRateHz: ECG_RATE_HZ,
    });
    ECG_LEADS.forEach((lead, index) => {
      const preview = drawnInChunks(
        createPreviewSampler(source, lead, 150),
        windowStartMs / ECG12_STEP_MS,
        count,
      );
      const samples = record.leads.at(index)?.samples ?? new Float32Array(0);
      expect(preview).toHaveLength(count);
      preview.forEach((value, at) => {
        expect(
          Math.abs(value - (samples.at(at) ?? Number.NaN)),
          `${lead} ${String(at)}`,
        ).toBeLessThan(1e-6);
      });
    });
  });

  it("C3-L12-018 re-samples the twelve leads once for the twelve cells that ask for the same range", () => {
    const counting = countingPreview(historyOf(0));
    const source = createPreviewSource(counting);
    ECG_LEADS.forEach((lead) => {
      createPreviewSampler(source, lead, 150)(10_000, 5);
    });
    expect(counting.freezes).toEqual([10_000]);
    createPreviewSampler(source, "II", 150)(10_004, 3);
    expect(counting.freezes).toHaveLength(1);
    createPreviewSampler(source, "II", 150)(10_000, 6);
    expect(counting.freezes).toHaveLength(2);
  });

  it("OQ-847 draws the part before the history as no signal and the first covered sample as signal", () => {
    const source = createPreviewSource(previewOf(historyOf(4000)));
    const values = createPreviewSampler(source, "II", 150)(3984, 8);
    expect(values.slice(0, 4)).toEqual([0, 0, 0, 0]);
    const range = source.read(3984 / ECG12_STEP_MS, 8);
    expect(range.uncovered).toBe(4);
    expect(values.slice(4)).toEqual(
      Array.from(range.samples.at(1)?.subarray(4) ?? [], (value) => value),
    );
  });

  it("OQ-847 draws no signal at all while the history covers nothing", () => {
    const source = createPreviewSource(previewOf(historyOf(0)));
    const empty = createPreviewSource({
      history: () => historyOf(0).history,
      coveredFromMs: () => undefined,
    });
    expect(createPreviewSampler(empty, "V1", 150)(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(empty.read(0, 5).uncovered).toBe(5);
    expect(source.read(0, 5).uncovered).toBe(0);
  });

  it("OQ-847 treats a history that is not covered at the asked time (a stale coverage) as no signal", () => {
    const device = historyOf(4000);
    const stale = createPreviewSource({
      history: () => device.history,
      coveredFromMs: () => 0,
    });
    expect(createPreviewSampler(stale, "II", 150)(0, 3)).toEqual([0, 0, 0]);
    expect(stale.read(0, 3).uncovered).toBe(3);
    expect(stale.marks(0, 3000).centres).toEqual([]);
  });

  it("OQ-847 rethrows every other error of the history: a read and the marks fail with it", () => {
    const device = historyOf(0);
    const failing = {
      ...observedHistory(device.history, []),
      freeze: (): never => {
        throw new TwelveLeadError("INVALID_RANGE", "The history is broken");
      },
    };
    const source = createPreviewSource({ history: () => failing, coveredFromMs: () => 0 });
    expect(() => source.read(0, 5)).toThrow("The history is broken");
    expect(() => source.marks(0, 5000)).toThrow("The history is broken");
  });

  it("C3-L12-012 reads a range of more than 10 s in chunks of 10 s: 5 times 2 501 samples are one range", () => {
    const source = createPreviewSource(previewOf(historyOf(0)));
    const range = source.read(4000 / ECG12_STEP_MS, 2501 * 5);
    expect(range.count).toBe(12_505);
    expect(range.uncovered).toBe(0);
    expect(range.samples.every((lead) => lead.length === 12_505)).toBe(true);
  });

  it("C3-L12-019 gives the periods of a lead that is off as no signal and draws 0 there", () => {
    const device = historyOf(0);
    device.applyPatient(
      12_000,
      monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: [] } } }),
    );
    const source = createPreviewSource(previewOf(device));
    const marks = source.marks(8000, 16_000);
    const v1 = marks.noSignal.at(ECG_LEADS.indexOf("V1")) ?? [];
    expect(v1).toEqual([{ fromMs: 12_000, toMs: 16_000 }]);
    expect(marks.noSignal.at(ECG_LEADS.indexOf("II"))).toEqual([]);
    const sampled = createPreviewSampler(source, "V1", 150)(12_000, 4);
    expect(sampled).toEqual([0, 0, 0, 0]);
    expect(createPreviewSampler(source, "V1", 150)(11_000, 4).some((value) => value !== 0)).toBe(
      true,
    );
  });

  it("C3-L12-013 finds the centres of the QRS complexes of a period, each inside it", () => {
    const source = createPreviewSource(previewOf(historyOf(0)));
    const marks = source.marks(2000, 9000);
    expect(marks.centres.length).toBeGreaterThanOrEqual(6);
    marks.centres.forEach((centre) => {
      expect(centre).toBeGreaterThanOrEqual(2000);
      expect(centre).toBeLessThan(9000);
    });
  });
});
