import { describe, expect, it } from "vitest";

import { TWELVE_LEAD_WINDOW_MS, resampleSignal } from "@openresus/device-sdk/twelve-lead";
import type { EcgLeads } from "@openresus/protocol";
import { ECG_LEADS, ECG_SAMPLE_RATE_HZ } from "@openresus/waveforms";

import { patientWith } from "../monitoring/patient.test-support.js";
import { createDeviceHistory } from "../twelve-lead/device-history.js";
import { frozenTracesOf } from "./twelve-lead-frozen.js";
import {
  BASELINE_FROM_TOP,
  CELL_WIDTH,
  COLUMN_SECONDS,
  LEAD_I_CELL,
  PX_PER_MV,
  ROW_SECONDS,
  SWEEP_PX_PER_S,
  TRACE_CELLS,
} from "./twelve-lead-layout.js";
import { STEP_MS, createLeadSource } from "./twelve-lead-source.js";
import { cellSweepConfigOf, createLeadSampler } from "./twelve-lead-sweep.js";

import type { DeviceHistory } from "../twelve-lead/device-history.js";

function historyWith(leads: EcgLeads, secondLeads?: EcgLeads): DeviceHistory {
  const device = createDeviceHistory();
  device.applyPatient(0, patientWith({ attachments: { ecgLeads: leads } }));
  if (secondLeads !== undefined) {
    device.applyPatient(5000, patientWith({ attachments: { ecgLeads: secondLeads } }));
  }
  return device;
}

describe("MonitorB8 12-lead traces: time base and layout (B8-L12-008, OQ-1301, OQ-1490)", () => {
  it("B8-L12-008 OQ-1490 a column is 2.5 s wide and a rhythm row 10 s at one speed: 264 / 2.5 = 105.6 px/s", () => {
    expect(COLUMN_SECONDS).toBe(2.5);
    expect(ROW_SECONDS).toBe(10);
    expect(SWEEP_PX_PER_S).toBeCloseTo(105.6, 6);
    expect(CELL_WIDTH / COLUMN_SECONDS).toBe(SWEEP_PX_PER_S);
    const cell = TRACE_CELLS.find((entry) => entry.kind === "cell");
    const rhythm = TRACE_CELLS.find((entry) => entry.kind === "rhythm");
    expect(cell?.box.width).toBe(CELL_WIDTH);
    expect(rhythm?.box.width).toBe(4 * CELL_WIDTH);
    expect((rhythm?.box.width ?? 0) / SWEEP_PX_PER_S).toBeCloseTo(10, 6);
    expect(TRACE_CELLS).toHaveLength(15);
    expect(TRACE_CELLS.map((entry) => entry.spanMs).slice(10)).toEqual([
      2500, 2500, 10_000, 10_000, 10_000,
    ]);
  });

  it("B8-L12-010 OQ-1490 the sweep of a cell has the box of the cell, the rate of the engine, and the speed of the time base, independent of Hemo Sweep Speed", () => {
    const device = historyWith({ set: "twelveLead", off: [] });
    const source = createLeadSource(device);
    const config = cellSweepConfigOf(LEAD_I_CELL, "#84F0B8", 1234, createLeadSampler(source, "I"));
    expect(config.rect).toEqual({ x: 197, y: 286, width: 264, height: 90 });
    expect(config.sampleRateHz).toBe(ECG_SAMPLE_RATE_HZ);
    expect(config.speedMmPerS * config.pxPerMm).toBeCloseTo(SWEEP_PX_PER_S, 6);
    expect(config.originMs).toBe(1234);
    expect(config.mapping).toMatchObject({
      gainPxPerUnit: 1,
      baselineY: BASELINE_FROM_TOP,
      minY: 0,
      maxY: 89,
    });
    expect(config.disconnected).toBe(false);
  });
});

describe("MonitorB8 12-lead live source (B8-L12-010, B8-ECG-018)", () => {
  it("B8-L12-010 draws a lead from the history with the shared re-sampler: the samples equal the re-sample, 1 mV being 34 px", () => {
    const device = historyWith({ set: "twelveLead", off: [] });
    const source = createLeadSource(device);
    const sample = createLeadSampler(source, "II");
    const first = 500;
    const drawn = sample(first * STEP_MS, 50);
    const signal = device.history.freeze(first * STEP_MS);
    const reference = resampleSignal(signal, {
      t0Ms: first * STEP_MS,
      count: 50,
      sampleRateHz: ECG_SAMPLE_RATE_HZ,
    });
    const lead = reference.leads.at(ECG_LEADS.indexOf("II"));
    expect(drawn).toHaveLength(50);
    drawn.forEach((value, index) => {
      expect(value).toBeCloseTo((lead?.samples.at(index) ?? 0) * PX_PER_MV, 4);
    });
    expect(drawn.some((value) => Math.abs(value) > 1)).toBe(true);
  });

  it("B8-L12-010 reads the twelve leads once for the cells that ask for the same range in a frame", () => {
    const device = historyWith({ set: "twelveLead", off: [] });
    let freezes = 0;
    const source = createLeadSource({
      ...device,
      history: {
        ...device.history,
        freeze: (start) => {
          freezes += 1;
          return device.history.freeze(start);
        },
      },
    });
    for (const lead of ["I", "II", "V1", "V6"] as const) {
      createLeadSampler(source, lead)(400 * STEP_MS, 25);
    }
    expect(freezes).toBe(1);
    createLeadSampler(source, "III")(410 * STEP_MS, 10);
    expect(freezes).toBe(1);
  });

  it("B8-L12-010 reads a second ahead, so that sixty frames of a second share one re-sample, and forgets the read-ahead when a new snapshot arrives", () => {
    const device = historyWith({ set: "twelveLead", off: [] });
    let freezes = 0;
    const source = createLeadSource({
      ...device,
      history: {
        ...device.history,
        freeze: (start) => {
          freezes += 1;
          return device.history.freeze(start);
        },
      },
    });
    const sample = createLeadSampler(source, "II");
    for (let frame = 0; frame < 60; frame += 1) {
      sample((400 + frame * 4) * STEP_MS, 4);
    }
    expect(freezes).toBe(1);
    sample(660 * STEP_MS, 4);
    expect(freezes).toBe(2);
    device.applyPatient(
      3000,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: ["V6"] } } }),
    );
    const flat = createLeadSampler(source, "V6")(4000, 4);
    expect(freezes).toBe(3);
    expect(flat).toEqual([0, 0, 0, 0]);
  });

  it("B8-ECG-018 B8-L12-010 a lead that is not usable is the flat line at the baseline from the time it went off on, the others keep their signal", () => {
    const device = historyWith({ set: "twelveLead", off: [] }, { set: "twelveLead", off: ["V3"] });
    const source = createLeadSource(device);
    const v3 = createLeadSampler(source, "V3");
    const v4 = createLeadSampler(source, "V4");
    const before = v3(4000, 250);
    const after = v3(5000, 250);
    expect(before.some((value) => Math.abs(value) > 0.5)).toBe(true);
    expect(after.every((value) => value === 0)).toBe(true);
    expect(v4(5000, 250).some((value) => Math.abs(value) > 0.5)).toBe(true);
  });

  it("B8-ECG-018 B8-L12-010 before the history starts every lead is flat, and so is every lead while the history covers nothing", () => {
    const device = createDeviceHistory();
    const empty = createLeadSource(device);
    expect(createLeadSampler(empty, "II")(1000, 10).every((value) => value === 0)).toBe(true);
    device.applyPatient(
      2000,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
    );
    const source = createLeadSource(device);
    const sample = createLeadSampler(source, "II");
    expect(sample(1000, 100).every((value) => value === 0)).toBe(true);
    expect(sample(2000, 250).some((value) => Math.abs(value) > 0.5)).toBe(true);
  });

  it("B8-L12-010 a range that starts before the history and goes into it is flat up to the start", () => {
    const device = createDeviceHistory();
    device.applyPatient(
      2000,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
    );
    const source = createLeadSource(device);
    const drawn = createLeadSampler(source, "II")(1000, 500);
    expect(drawn.slice(0, 250).every((value) => value === 0)).toBe(true);
    expect(drawn.slice(250).some((value) => Math.abs(value) > 0.5)).toBe(true);
  });
});

describe("MonitorB8 12-lead still traces (B8-L12-015, B8-L12-017)", () => {
  function window(leads: EcgLeads, second?: EcgLeads): ReturnType<typeof frozenTracesOf> {
    const device = historyWith(leads, second);
    return frozenTracesOf(device.history.freeze(0), 0);
  }

  it("B8-L12-017 draws the twelve cells and the three rhythm rows, one point per pixel column, inside their boxes", () => {
    const traces = window({ set: "twelveLead", off: [] });
    expect(traces).toHaveLength(15);
    for (const trace of traces) {
      const points = trace.points.split(" ").map((point) => point.split(",").map(Number));
      expect(points).toHaveLength(trace.cell.box.width);
      for (const [x, y] of points) {
        expect(x).toBeGreaterThanOrEqual(trace.cell.box.left);
        expect(x).toBeLessThan(trace.cell.box.left + trace.cell.box.width);
        expect(y).toBeGreaterThanOrEqual(trace.cell.box.top);
        expect(y).toBeLessThanOrEqual(trace.cell.box.top + trace.cell.box.height - 1);
      }
    }
    expect(TWELVE_LEAD_WINDOW_MS).toBe(10_000);
  });

  it("B8-L12-008 B8-L12-017 a column shows its own 2.5 s: V1 in the third column is the stretch from 5 s to 7.5 s of the rhythm row V1, at the same speed", () => {
    const traces = window({ set: "twelveLead", off: [] });
    const heights = (kind: "cell" | "rhythm", lead: string): readonly number[] => {
      const trace = traces.find((entry) => entry.cell.kind === kind && entry.cell.lead === lead);
      return (trace?.points ?? "")
        .split(" ")
        .map((point) => Number(point.split(",")[1]) - (trace?.cell.box.top ?? 0));
    };
    const cell = heights("cell", "V1");
    const row = heights("rhythm", "V1");
    expect(cell).toHaveLength(CELL_WIDTH);
    expect(row).toHaveLength(4 * CELL_WIDTH);
    expect(cell).toEqual(row.slice(2 * CELL_WIDTH, 3 * CELL_WIDTH));
    expect(cell).not.toEqual(row.slice(0, CELL_WIDTH));
  });

  it("B8-L12-015 leaves the cell that is skipped out: the 14 other traces are drawn", () => {
    const device = historyWith({ set: "twelveLead", off: [] });
    const traces = frozenTracesOf(device.history.freeze(0), 0, LEAD_I_CELL);
    expect(traces).toHaveLength(14);
    expect(traces.some((trace) => trace.cell.kind === "cell" && trace.cell.lead === "I")).toBe(
      false,
    );
    expect(traces.some((trace) => trace.cell.kind === "rhythm" && trace.cell.lead === "II")).toBe(
      true,
    );
  });

  it("B8-ECG-018 B8-L12-017 a lead that was off for the second half of the window is the flat line there", () => {
    const traces = window({ set: "twelveLead", off: [] }, { set: "twelveLead", off: ["V1"] });
    const rhythm = traces.find((trace) => trace.cell.kind === "rhythm" && trace.cell.lead === "V1");
    const ys = (rhythm?.points ?? "").split(" ").map((point) => Number(point.split(",")[1]));
    const baseline = (rhythm?.cell.box.top ?? 0) + BASELINE_FROM_TOP;
    expect(ys.slice(Math.ceil(ys.length / 2) + 2).every((y) => y === baseline)).toBe(true);
    expect(ys.slice(0, ys.length / 2).some((y) => y !== baseline)).toBe(true);
  });
});
