import { describe, expect, it } from "vitest";

import { qrsOnsetsOf } from "@openresus/device-sdk/twelve-lead";
import type { EcgLead } from "@openresus/waveforms";

import { monitoredPatient } from "../../monitoring/fixtures.test-support.js";
import { freezeWindow } from "../../twelve-lead/acquisition.js";
import { FROZEN_SAMPLES, frozenGridOf, noHistoryGrid, resampleWindow } from "./ecg12-frozen.js";
import { historyOf } from "./ecg12-history-rig.test-support.js";
import {
  ECG12_BASELINE_Y,
  ECG12_CELLS,
  ECG12_PX_PER_MS,
  ECG12_PX_PER_MV_AT_X1,
  ECG12_TRACE_WIDTH,
} from "./ecg12-layout.js";
import { ECG12_STEP_MS } from "./ecg12-source.js";

import type { FrozenWindow } from "../../twelve-lead/index.js";
import type { FrozenCell, FrozenGrid } from "./ecg12-frozen.js";

/** A window of the history of a patient on the 6-pole cable, with the lead V3 off from 4 s into it. */
function windowWithV3Off(): FrozenWindow {
  const device = historyOf(0);
  device.applyPatient(
    14_000,
    monitoredPatient({ attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } }),
  );
  const window = freezeWindow(device, 10_000);
  if (window === undefined) {
    throw new Error("The history covers the window");
  }
  return window;
}

/** The cell of a lead in the frozen grid. */
function cellOf(grid: FrozenGrid, lead: EcgLead): FrozenCell {
  const found = grid.cells.find((entry) => entry.cell.lead === lead);
  if (found === undefined) {
    throw new Error(`No cell ${lead}`);
  }
  return found;
}

/** The top row of the cell of a lead. */
function topOf(lead: EcgLead): number {
  return ECG12_CELLS.find((entry) => entry.lead === lead)?.rect.y ?? Number.NaN;
}

function pointsOf(text: string): readonly (readonly [number, number])[] {
  return text.split(" ").map((pair) => {
    const [x = Number.NaN, y = Number.NaN] = pair.split(",").map(Number);
    return [x, y] as const;
  });
}

describe("the frozen grid", () => {
  it("C3-L12-026 re-samples the saved window once: 2 500 samples at 250 Hz from its start", () => {
    const window = windowWithV3Off();
    const drawn = resampleWindow(window);
    expect(drawn.count).toBe(FROZEN_SAMPLES);
    expect(drawn.t0Ms).toBe(10_000);
    expect(drawn.sampleRateHz).toBe(250);
    expect(drawn.leads).toHaveLength(12);
  });

  it("C3-L12-026 writes the samples in time order from x 48 and x 368 at the px per ms of the preview sweep, without an erase gap", () => {
    const window = windowWithV3Off();
    const grid = frozenGridOf(window, resampleWindow(window), 1, 150);
    const lead1 = cellOf(grid, "I");
    const v1 = cellOf(grid, "V1");
    const first = pointsOf(lead1.runs.at(0) ?? "");
    expect(first.at(0)?.[0]).toBeCloseTo(48, 2);
    expect(pointsOf(v1.runs.at(0) ?? "").at(0)?.[0]).toBeCloseTo(368, 2);
    expect(lead1.runs).toHaveLength(1);
    const last = pointsOf(lead1.runs.at(0) ?? "").at(-1);
    expect(last?.[0]).toBeCloseTo(48 + (FROZEN_SAMPLES - 1) * ECG12_STEP_MS * ECG12_PX_PER_MS, 2);
    expect(last?.[0]).toBeLessThan(48 + ECG12_TRACE_WIDTH);
    first.slice(1).forEach(([x], index) => {
      expect(x).toBeGreaterThan(first.at(index)?.[0] ?? Number.POSITIVE_INFINITY);
    });
  });

  it("C3-L12-012 scales the samples by 20 px per mV times the gain around the cell row +26, kept inside the cell", () => {
    const window = windowWithV3Off();
    const drawn = resampleWindow(window);
    const lead = drawn.leads.at(1)?.samples ?? new Float32Array(0);
    const top = topOf("II");
    for (const gain of [0.25, 0.5, 1, 2] as const) {
      const grid = frozenGridOf(window, drawn, gain, 150);
      const points = pointsOf(cellOf(grid, "II").runs.at(0) ?? "");
      points.forEach(([, y], index) => {
        const raw = ECG12_BASELINE_Y - (lead.at(index) ?? 0) * ECG12_PX_PER_MV_AT_X1 * gain;
        const expected = top + Math.min(Math.max(raw, 0), 52);
        expect(y).toBeCloseTo(expected, 1);
      });
    }
  });

  it("OQ-846 averages only the samples of the window at its start while the low pass is 40 Hz", () => {
    const window = windowWithV3Off();
    const drawn = resampleWindow(window);
    const lead = drawn.leads.at(1)?.samples ?? new Float32Array(0);
    const grid = frozenGridOf(window, drawn, 1, 40);
    const points = pointsOf(cellOf(grid, "II").runs.at(0) ?? "");
    const top = topOf("II");
    const y = (value: number): number => top + ECG12_BASELINE_Y - value * ECG12_PX_PER_MV_AT_X1;
    const [a = 0, b = 0, c = 0] = lead;
    expect(points.at(0)?.[1]).toBeCloseTo(y(a), 1);
    expect(points.at(1)?.[1]).toBeCloseTo(y((a + b) / 2), 1);
    expect(points.at(2)?.[1]).toBeCloseTo(y((a + b + c) / 3), 1);
  });

  it("C3-L12-019 draws the stretch of a lead that was off as dots and breaks the trace there", () => {
    const window = windowWithV3Off();
    const grid = frozenGridOf(window, resampleWindow(window), 1, 150);
    const v3 = cellOf(grid, "V3");
    expect(v3.runs).toHaveLength(1);
    const lastX = pointsOf(v3.runs.at(0) ?? "").at(-1)?.[0] ?? 0;
    expect(lastX).toBeCloseTo(368 + (4000 - ECG12_STEP_MS) * ECG12_PX_PER_MS, 1);
    expect(v3.dots.at(0)?.x).toBe(368 + Math.ceil(4000 * ECG12_PX_PER_MS - 0.5));
    v3.dots.forEach((run) => {
      expect(run.width).toBeLessThanOrEqual(2);
    });
    expect(cellOf(grid, "V4").dots).toEqual([]);
  });

  it("C3-L12-013 places the markers under the centres of the QRS complexes of the window", () => {
    const window = windowWithV3Off();
    const grid = frozenGridOf(window, resampleWindow(window), 1, 150);
    const centres = qrsOnsetsOf(window.signal).map((qrs) => qrs.atMs + qrs.qrsMs / 2);
    expect(grid.markers).toHaveLength(centres.filter((centre) => centre >= 10_000).length);
    grid.markers.forEach((x, index) => {
      expect(x).toBeCloseTo(48 + ((centres.at(index) ?? 0) - 10_000) * ECG12_PX_PER_MS, 3);
    });
  });

  it("OQ-847 shows the no-signal line in all twelve cells and no markers without a saved window", () => {
    const grid = noHistoryGrid();
    expect(grid.cells).toHaveLength(12);
    expect(grid.markers).toEqual([]);
    grid.cells.forEach((entry) => {
      expect(entry.runs).toEqual([]);
      expect(entry.dots).toHaveLength(59);
      expect(entry.dots.at(0)?.x).toBe(entry.cell.trace.x);
      expect(entry.dots.at(-1)).toEqual({ x: entry.cell.trace.x + 232, width: 2 });
    });
  });
});
