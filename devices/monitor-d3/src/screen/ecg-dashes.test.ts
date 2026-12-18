import { describe, expect, it } from "vitest";

import { planSweep } from "@openresus/device-sdk/sweep";
import type { DashedLineCommand, PolylineCommand, SweepCommand } from "@openresus/device-sdk/sweep";

import { withTrace } from "../monitoring/ecg-trace.js";
import { columnsOfSpan, invalidColumnsOf, withDashes } from "./ecg-dashes.js";
import { boxOf } from "./layout.js";
import { sweepConfigOf } from "./sweep.js";
import { SCREEN_THEME } from "./theme.js";

import type { Trace } from "../monitoring/ecg-trace.js";

const COLOUR = SCREEN_THEME.palettes.fullColour.ecg;

/** The ECG row `wave1` of Monitor mode, 129 px high, origin 0, 25 mm/s: 131.25 px/s over the band x 12..524. */
const CONFIG = sweepConfigOf({
  box: boxOf(0, 47, 533, 175),
  kind: "ecg1",
  speedMmPerS: 25,
  originMs: 0,
  colour: COLOUR,
  sample: (_t0, count) => Array.from({ length: count }, () => 0),
});

/** A history: valid, then not valid from `from` to `to` (or to the end), then valid. */
function gap(from: number, to?: number): Trace {
  const start = withTrace(withTrace([], "II", 0), undefined, from);
  return to === undefined ? start : withTrace(start, "II", to);
}

const dashes = (commands: readonly SweepCommand[]): readonly DashedLineCommand[] =>
  commands.filter((command): command is DashedLineCommand => command.kind === "dashedLine");
const lines = (commands: readonly SweepCommand[]): readonly PolylineCommand[] =>
  commands.filter((command): command is PolylineCommand => command.kind === "polyline");

describe("MonitorD3 ECG dashed line: columns of a span", () => {
  it("D3-ECG-027 a span is the columns the write point crossed in it: 1 s at 131.25 px/s from the origin is 0..131.25", () => {
    expect(columnsOfSpan(CONFIG, 0, 1000)).toEqual([{ from: 0, to: 131.25 }]);
    expect(columnsOfSpan(CONFIG, 1000, 2000)).toEqual([{ from: 131.25, to: 262.5 }]);
  });

  it("D3-ECG-027 a span that crosses the right edge is two ranges and a span of a whole sweep or more is the whole band", () => {
    const [first, second] = columnsOfSpan(CONFIG, 3000, 4500);
    expect(first?.from).toBeCloseTo(393.75, 6);
    expect(first?.to).toBe(513);
    expect(second).toEqual({ from: 0, to: 4500 * 0.13125 - 513 });
    expect(columnsOfSpan(CONFIG, 0, 3914)).toEqual([{ from: 0, to: 513 }]);
  });

  it("D3-ECG-027 a span in a later sweep is placed in the band by the wrap: 4 s to 5 s is 12 to 143 px", () => {
    const [range] = columnsOfSpan(CONFIG, 4000, 5000);
    expect(range?.from).toBeCloseTo(4000 * 0.13125 - 513, 6);
    expect(range?.to).toBeCloseTo(5000 * 0.13125 - 513, 6);
  });
});

describe("MonitorD3 ECG dashed line: the frames", () => {
  it("D3-ECG-027 a full redraw of a row that never had a valid signal writes the dashes from the origin up to the write position only, 13 px on and 13 px off on the grid of the band", () => {
    const plan = planSweep(CONFIG, undefined, 2000);
    const commands = withDashes(plan.commands, {
      config: CONFIG,
      trace: [],
      previousMs: undefined,
      nowMs: 2000,
    });
    expect(lines(commands)).toEqual([]);
    const drawn = dashes(commands);
    expect(drawn).toHaveLength(11);
    expect(drawn.map((dash) => dash.x1)).toEqual(
      Array.from({ length: 11 }, (_unused, index) => 12 + 26 * index),
    );
    expect(drawn.at(0)).toMatchObject({ x2: 25, y: 47 + 64, lineWidth: 2, colour: COLOUR });
    expect(drawn.at(-1)).toMatchObject({ x1: 12 + 260, x2: 12 + 262.5 });
    expect(drawn.every((dash) => dash.dash.dashPx === 13 && dash.dash.gapPx === 13)).toBe(true);
  });

  it("D3-ECG-027 a row that was valid keeps its trace to the left and writes the dashes from the sweep position on: 1 s valid, then not valid", () => {
    const trace = gap(1000);
    const plan = planSweep(CONFIG, undefined, 2000);
    const commands = withDashes(plan.commands, {
      config: CONFIG,
      trace,
      previousMs: undefined,
      nowMs: 2000,
    });
    const xs = lines(commands).flatMap((line) => line.points.map((point) => point.x - 12));
    expect(Math.max(...xs)).toBeLessThan(131.25);
    const first = dashes(commands).at(0);
    // The span starts at x 131.25, inside the dash cell 130..143 of the grid: that dash is cut to the span.
    expect(first?.x1).toBe(12 + 131.25);
    expect(first?.x2).toBe(12 + 143);
  });

  it("D3-ECG-027 D3-SCR-036 the pieces of two frames meet on one device pixel edge, so the antialiased edges leave no dimmer seam", () => {
    const trace = gap(1000);
    const frame = { config: CONFIG, trace, pixelPx: 1 / 0.9 };
    const first = planSweep(CONFIG, undefined, 2000);
    const second = planSweep(CONFIG, first.state, 2010);
    const before = dashes(
      withDashes(first.commands, { ...frame, previousMs: undefined, nowMs: 2000 }),
    ).at(-1);
    const after = dashes(
      withDashes(second.commands, { ...frame, previousMs: 2000, nowMs: 2010 }),
    ).at(0);
    expect(after?.x1).toBeCloseTo(before?.x2 ?? Number.NaN, 9);
    // The meeting edge is a whole device pixel: 0.9 device px per logical px.
    const device = ((after?.x1 ?? 0) - 12) * 0.9;
    expect(device).toBeCloseTo(Math.round(device), 6);
  });

  it("D3-ECG-027 the trace resumes at the sweep position when the row is valid again: nothing of the trace is drawn in the invalid span", () => {
    const trace = gap(1000, 2000);
    const plan = planSweep(CONFIG, undefined, 3000);
    const commands = withDashes(plan.commands, {
      config: CONFIG,
      trace,
      previousMs: undefined,
      nowMs: 3000,
    });
    const traceXs = lines(commands).flatMap((line) => line.points.map((point) => point.x - 12));
    expect(traceXs.some((x) => x > 131.25 && x < 262.5)).toBe(false);
    expect(traceXs.some((x) => x >= 262.5)).toBe(true);
    expect(traceXs.some((x) => x < 131.25)).toBe(true);
    const lastDash = dashes(commands).at(-1);
    expect(lastDash?.x2).toBeLessThanOrEqual(12 + 262.5);
  });

  it("D3-ECG-027 an incremental frame writes the dashes of the time since the previous frame only", () => {
    const first = planSweep(CONFIG, undefined, 2000);
    const next = planSweep(CONFIG, first.state, 2100);
    const commands = withDashes(next.commands, {
      config: CONFIG,
      trace: gap(1000),
      previousMs: 2000,
      nowMs: 2100,
    });
    const drawn = dashes(commands);
    expect(drawn.length).toBeGreaterThan(0);
    expect(Math.min(...drawn.map((dash) => dash.x1))).toBeGreaterThanOrEqual(12 + 262.5 - 13);
    expect(Math.max(...drawn.map((dash) => dash.x2))).toBeLessThanOrEqual(
      12 + 262.5 + 13.125 + 0.001,
    );
    expect(commands.some((command) => command.kind === "erase")).toBe(true);
  });

  it("D3-ECG-027 a frame of a valid row returns the commands of the SDK unchanged", () => {
    const first = planSweep(CONFIG, undefined, 2000);
    const next = planSweep(CONFIG, first.state, 2100);
    expect(
      withDashes(next.commands, {
        config: CONFIG,
        trace: withTrace([], "II", 0),
        previousMs: 2000,
        nowMs: 2100,
      }),
    ).toBe(next.commands);
  });

  it("D3-ECG-027 D3-SCR-117 the dashes of the last sweep wrap with the write point: invalid from 3.5 s, frame at 4.5 s", () => {
    const trace = gap(3500);
    const plan = planSweep(CONFIG, undefined, 4500);
    const commands = withDashes(plan.commands, {
      config: CONFIG,
      trace,
      previousMs: undefined,
      nowMs: 4500,
    });
    const xs = dashes(commands).map((dash) => dash.x1 - 12);
    expect(Math.max(...xs)).toBeGreaterThan(450);
    expect(Math.min(...xs)).toBe(0);
    expect(
      invalidColumnsOf({ config: CONFIG, trace, previousMs: undefined, nowMs: 4500 }),
    ).toHaveLength(2);
  });

  it("D3-ECG-027 nothing is written before the origin of the row: a row created at 1 s has dashes from there", () => {
    const late = { ...CONFIG, originMs: 1000 };
    const plan = planSweep(late, undefined, 2000);
    const commands = withDashes(plan.commands, {
      config: late,
      trace: [],
      previousMs: undefined,
      nowMs: 2000,
    });
    expect(Math.max(...dashes(commands).map((dash) => dash.x2 - 12))).toBeCloseTo(131.25, 6);
  });
});
