import { describe, expect, it } from "vitest";

import { planSweep } from "./plan-sweep.js";
import { SweepError } from "./sweep-error.js";
import {
  UNIT_FACTORS,
  createTestConfig,
  evenFrames,
  renderFrames,
  testSampler,
} from "./sweep-fixtures.test-support.js";
import { valueToY } from "./sweep-math.js";

import type {
  EraseCommand,
  PolylineCommand,
  SweepCommand,
  SweepPoint,
  SweepSampler,
  SweepState,
} from "./sweep-types.js";

/** 0.05 px/ms: 1000 ms is 50 px. The write point is at the left edge at 1000 ms. */
const ORIGIN = 1000;

/** One request to the sample function. */
interface SampleCall {
  readonly t0: number;
  readonly count: number;
}

function pointAt(run: PolylineCommand | undefined, index: number): SweepPoint {
  const point = run?.points.at(index);
  if (point === undefined) {
    throw new Error(`The run has no point at ${String(index)}`);
  }
  return point;
}

function erasesOf(commands: readonly SweepCommand[]): readonly EraseCommand[] {
  return commands.filter((command): command is EraseCommand => command.kind === "erase");
}

function polylinesOf(commands: readonly SweepCommand[]): readonly PolylineCommand[] {
  return commands.filter((command): command is PolylineCommand => command.kind === "polyline");
}

/** The state of a channel after a frame at `nowMs`. */
function stateAt(nowMs: number): SweepState {
  return planSweep(createTestConfig(), undefined, nowMs).state;
}

function errorCodeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test only needs the error code; anything that is not a SweepError is a failure.
    return error instanceof SweepError ? error.code : "NOT_A_SWEEP_ERROR";
  }
  return undefined;
}

describe("first frame", () => {
  it("clears the rectangle and erases the gap at the write point", () => {
    const plan = planSweep(createTestConfig(), undefined, ORIGIN);
    expect(plan.commands).toEqual([
      { kind: "erase", x: 10, y: 20, width: 200, height: 60 },
      { kind: "erase", x: 10, y: 20, width: 8, height: 60 },
    ]);
    expect(plan.state).toEqual({ nowMs: ORIGIN, lastIndex: 250, disconnected: false });
  });

  it("counts times before the origin as the origin", () => {
    const plan = planSweep(createTestConfig(), undefined, ORIGIN - 500);
    expect(plan.state.nowMs).toBe(ORIGIN);
    expect(polylinesOf(plan.commands)).toEqual([]);
    expect(plan.state.lastIndex).toBe(250);
  });

  it("draws nothing but the cleared rectangle and the gap before the second sample exists", () => {
    const plan = planSweep(createTestConfig(), undefined, ORIGIN + 3);
    expect(polylinesOf(plan.commands)).toEqual([]);
    const withTwo = planSweep(createTestConfig(), undefined, ORIGIN + 4);
    expect(polylinesOf(withTwo.commands)).toHaveLength(1);
    expect(polylinesOf(withTwo.commands)[0]?.points).toHaveLength(2);
  });

  it("draws the trace from the samples since the origin, behind the write point", () => {
    const plan = planSweep(createTestConfig(), undefined, ORIGIN + 400);
    const runs = polylinesOf(plan.commands);
    const points = runs.flatMap((run) => run.points);
    // 101 samples (250..350); the sample where the run is split between the older and the newest samples is in both.
    expect(points).toHaveLength(102);
    expect(points[0]?.x).toBeCloseTo(10, 9);
    expect(points.at(-1)?.x).toBeCloseTo(30, 9);
    expect(erasesOf(plan.commands).at(-1)).toEqual({
      kind: "erase",
      x: 30,
      y: 20,
      width: 8,
      height: 60,
    });
  });
});

describe("frame after frame", () => {
  const config = createTestConfig();

  it("L15-SCR-005 erases the gap ahead of the write point and the sweep behind it is drawn", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 1000), ORIGIN + 1400);
    // Write point 50 -> 70 px; the erased columns run from 50 + 8 to 70 + 8, in stage px from 68.
    expect(erasesOf(plan.commands)).toEqual([
      { kind: "erase", x: 68, y: 20, width: 20, height: 60 },
    ]);
    const [run] = polylinesOf(plan.commands);
    expect(run?.points[0]?.x).toBeCloseTo(60, 9);
    expect(run?.points.at(-1)?.x).toBeCloseTo(80, 9);
    expect(run?.points).toHaveLength(101);
  });

  it("L15-SCR-005 OQ-210 keeps the gap width at the configured 8 to 10 px", () => {
    for (const gap of [8, 9, 10]) {
      const gapped = createTestConfig({ eraseGapPx: gap });
      const plan = planSweep(gapped, undefined, ORIGIN + 2000);
      expect(erasesOf(plan.commands).at(-1)).toEqual({
        kind: "erase",
        x: 110,
        y: 20,
        width: gap,
        height: 60,
      });
    }
  });

  it("erases nothing and draws nothing when no time has passed", () => {
    const previous = stateAt(ORIGIN + 1000);
    const plan = planSweep(config, previous, ORIGIN + 1000);
    expect(plan.commands).toEqual([]);
    expect(plan.state).toEqual(previous);
  });

  it("draws nothing but erases when time has passed but no new sample is due", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 1000), ORIGIN + 1002);
    expect(polylinesOf(plan.commands)).toEqual([]);
    expect(erasesOf(plan.commands)).toHaveLength(1);
    expect(plan.state.lastIndex).toBe(500);
  });

  it("erases spans that meet edge to edge from one frame to the next", () => {
    const first = planSweep(config, stateAt(ORIGIN + 1000), ORIGIN + 1130);
    const second = planSweep(config, first.state, ORIGIN + 1350);
    const [a] = erasesOf(first.commands);
    const [b] = erasesOf(second.commands);
    expect((a?.x ?? 0) + (a?.width ?? 0)).toBe(b?.x);
  });

  it("splits the erased columns where the gap wraps round the right edge", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 3700), ORIGIN + 3900);
    // Write point 185 -> 195 px; the gap spans columns 193..203, so 193..200 and 0..3.
    expect(erasesOf(plan.commands)).toEqual([
      { kind: "erase", x: 203, y: 20, width: 7, height: 60 },
      { kind: "erase", x: 10, y: 20, width: 3, height: 60 },
    ]);
  });

  it("wraps the write point to the left edge and continues the trace there", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 3900), ORIGIN + 4100);
    const runs = polylinesOf(plan.commands);
    expect(runs).toHaveLength(2);
    const [right, left] = runs;
    const edgeValue = testSampler(ORIGIN + 4000, 1)[0] ?? Number.NaN;
    expect(pointAt(right, -1).x).toBe(210);
    expect(pointAt(left, 0).x).toBe(10);
    expect(pointAt(right, -1).y).toBeCloseTo(valueToY(config, edgeValue), 9);
    expect(pointAt(left, 0).y).toBe(pointAt(right, -1).y);
    expect(pointAt(left, 1).x).toBeCloseTo(10.2, 9);
  });

  it("interpolates the value at the edge when a sample does not sit on it", () => {
    const shifted = createTestConfig({ originMs: ORIGIN + 1 });
    const plan = planSweep(shifted, stateAt(ORIGIN + 3900), ORIGIN + 4100);
    const [right, left] = polylinesOf(plan.commands);
    // The edge is reached at 5001 ms, a quarter of the way from the sample at 5000 ms to the one at 5004 ms.
    const [before = Number.NaN, after = Number.NaN] = testSampler(5000, 2).map((value) =>
      valueToY(shifted, value),
    );
    expect(pointAt(right, -1).x).toBe(210);
    expect(pointAt(right, -1).y).toBeCloseTo(before + 0.25 * (after - before), 9);
    expect(pointAt(left, 0).x).toBe(10);
    expect(pointAt(left, 0).y).toBe(pointAt(right, -1).y);
  });

  it("reads the samples on the sample grid, from the first sample not yet drawn", () => {
    const calls: SampleCall[] = [];
    const recording: SweepSampler = (t0, count) => {
      calls.push({ t0, count });
      return testSampler(t0, count);
    };
    const recorded = createTestConfig({ sample: recording });
    planSweep(recorded, stateAt(ORIGIN + 1000), ORIGIN + 1403);
    expect(calls).toEqual([{ t0: 2000, count: 101 }]);
    expect(calls.every((call) => call.t0 % 4 === 0)).toBe(true);
  });

  it("gives the same plan for the same inputs, whatever was planned in between", () => {
    const previous = stateAt(ORIGIN + 1000);
    const first = planSweep(config, previous, ORIGIN + 1400);
    planSweep(config, stateAt(ORIGIN + 2500), ORIGIN + 3333);
    const again = planSweep(createTestConfig(), previous, ORIGIN + 1400);
    expect(again).toEqual(first);
  });

  it("L15-SCR-061 draws the trace with the configured 2 px stroke", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 1000), ORIGIN + 1400);
    const runs = polylinesOf(plan.commands);
    expect(runs.length).toBeGreaterThan(0);
    expect(runs.map((run) => run.lineWidth)).toEqual(runs.map(() => 2));
    expect(runs.map((run) => run.colour)).toEqual(runs.map(() => "#00ff00"));
  });

  it("limits trace points to the clamp range of the channel", () => {
    const loud = createTestConfig({
      mapping: { gainPxPerUnit: 1000, baselineY: 30, minY: 2, maxY: 58 },
    });
    const plan = planSweep(loud, stateAt(ORIGIN + 1000), ORIGIN + 3000);
    const ys = polylinesOf(plan.commands).flatMap((run) => run.points.map((point) => point.y));
    expect(Math.min(...ys)).toBe(22);
    expect(Math.max(...ys)).toBe(78);
  });
});

describe("large time jumps", () => {
  const config = createTestConfig();

  it("draws frame by frame while the write point moves less than a sweep minus the gap", () => {
    // 3836 ms is 191.8 px; the limit is width - gap = 192 px.
    const plan = planSweep(config, stateAt(ORIGIN), ORIGIN + 3836);
    expect(erasesOf(plan.commands)[0]).toEqual({
      kind: "erase",
      x: 18,
      y: 20,
      width: 191.8,
      height: 60,
    });
  });

  it("redraws the whole sweep from the samples at the limit", () => {
    const plan = planSweep(config, stateAt(ORIGIN), ORIGIN + 3840);
    expect(erasesOf(plan.commands)[0]).toEqual({
      kind: "erase",
      x: 10,
      y: 20,
      width: 200,
      height: 60,
    });
    expect(polylinesOf(plan.commands).length).toBeGreaterThan(0);
  });

  it("redraws the whole sweep after a jump of many sweeps", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 100), ORIGIN + 60_000);
    expect(erasesOf(plan.commands)[0]).toEqual({
      kind: "erase",
      x: 10,
      y: 20,
      width: 200,
      height: 60,
    });
    const points = polylinesOf(plan.commands).reduce((sum, run) => sum + run.points.length, 0);
    // One sweep of samples (4000 ms at 250 Hz) plus the points added where the trace wraps.
    expect(points).toBeGreaterThan(900);
    expect(points).toBeLessThan(1100);
  });

  it("asks the samples for the visible part of the sweep only", () => {
    const calls: SampleCall[] = [];
    const recorded = createTestConfig({
      sample: (t0, count) => {
        calls.push({ t0, count });
        return testSampler(t0, count);
      },
    });
    planSweep(recorded, stateAt(ORIGIN), ORIGIN + 60_000);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.count).toBeLessThan(1001);
    expect(calls[0]?.t0).toBeGreaterThan(ORIGIN + 55_000);
  });

  it("redraws when time goes backwards", () => {
    const plan = planSweep(config, stateAt(ORIGIN + 3000), ORIGIN + 2000);
    expect(erasesOf(plan.commands)[0]).toEqual({
      kind: "erase",
      x: 10,
      y: 20,
      width: 200,
      height: 60,
    });
    expect(plan.state.nowMs).toBe(ORIGIN + 2000);
  });
});

describe("dashed baseline", () => {
  it("OQ-208 draws the dashed baseline once for a disconnected channel, at the rest line", () => {
    const disconnected = createTestConfig({ disconnected: true });
    const plan = planSweep(disconnected, undefined, ORIGIN + 500);
    expect(plan.commands).toEqual([
      { kind: "erase", x: 10, y: 20, width: 200, height: 60 },
      {
        kind: "dashedLine",
        x1: 10,
        x2: 210,
        y: 50,
        dash: { dashPx: 13, gapPx: 13 },
        lineWidth: 1,
        colour: "#00ff00",
      },
    ]);
    expect(plan.state.disconnected).toBe(true);
  });

  it("OQ-208 draws no trace and no erase bar while disconnected, and draws nothing more once the baseline is there", () => {
    const disconnected = createTestConfig({ disconnected: true });
    const first = planSweep(disconnected, undefined, ORIGIN + 500);
    const later = planSweep(disconnected, first.state, ORIGIN + 5000);
    expect(later.commands).toEqual([]);
    expect(polylinesOf(first.commands)).toEqual([]);
  });

  it("takes the dash pattern from the configuration", () => {
    const base = createTestConfig();
    const zeroLine = createTestConfig({
      disconnected: true,
      baseline: { ...base.baseline, dash: { dashPx: 3, gapPx: 2 }, colour: "#b0b0b0" },
    });
    const plan = planSweep(zeroLine, undefined, ORIGIN);
    expect(plan.commands.at(-1)).toMatchObject({
      kind: "dashedLine",
      dash: { dashPx: 3, gapPx: 2 },
      colour: "#b0b0b0",
    });
  });

  it("puts the line on the clamped rest line when the baseline lies outside the clamp", () => {
    const odd = createTestConfig({
      disconnected: true,
      mapping: { gainPxPerUnit: 12, baselineY: 70, minY: 2, maxY: 58 },
    });
    expect(planSweep(odd, undefined, ORIGIN).commands.at(-1)).toMatchObject({ y: 78 });
  });

  it("starts the trace over when the source connects", () => {
    const disconnected = planSweep(
      createTestConfig({ disconnected: true }),
      undefined,
      ORIGIN + 500,
    );
    const plan = planSweep(createTestConfig(), disconnected.state, ORIGIN + 900);
    expect(erasesOf(plan.commands)[0]).toEqual({
      kind: "erase",
      x: 10,
      y: 20,
      width: 200,
      height: 60,
    });
    expect(polylinesOf(plan.commands).length).toBeGreaterThan(0);
    expect(plan.state.disconnected).toBe(false);
  });

  it("replaces the trace with the baseline when the source disconnects", () => {
    const connected = planSweep(createTestConfig(), undefined, ORIGIN + 900);
    const plan = planSweep(createTestConfig({ disconnected: true }), connected.state, ORIGIN + 950);
    expect(plan.commands.map((command) => command.kind)).toEqual(["erase", "dashedLine"]);
  });

  it("OQ-209 draws a 13 px dash and a 13 px gap on a 1 px line in the channel colour", () => {
    const base = createTestConfig();
    const flat = createTestConfig({
      disconnected: true,
      rect: { x: 0, y: 0, width: 80, height: 40 },
      mapping: { gainPxPerUnit: 12, baselineY: 20.5, minY: 0, maxY: 40 },
      baseline: base.baseline,
    });
    const surface = renderFrames(flat, [ORIGIN], UNIT_FACTORS);
    const row = surface.rows()[20] ?? "";
    expect(row).toBe(
      `${"#".repeat(13)}${".".repeat(13)}${"#".repeat(13)}${".".repeat(13)}${"#".repeat(13)}${".".repeat(13)}${"#".repeat(2)}`,
    );
    expect(surface.rows().filter((line) => line.includes("#"))).toHaveLength(1);
  });

  it("OQ-209 draws the short dashes of a zero line as 3 px dashes with 2 px gaps", () => {
    const base = createTestConfig();
    const zero = createTestConfig({
      disconnected: true,
      rect: { x: 0, y: 0, width: 20, height: 40 },
      mapping: { gainPxPerUnit: 12, baselineY: 20.5, minY: 0, maxY: 40 },
      baseline: { ...base.baseline, dash: { dashPx: 3, gapPx: 2 } },
    });
    expect(renderFrames(zero, [ORIGIN], UNIT_FACTORS).rows()[20]).toBe("###..###..###..###..");
  });
});

describe("bad input", () => {
  it("rejects a time that is not finite", () => {
    expect(errorCodeOf(() => planSweep(createTestConfig(), undefined, Number.NaN))).toBe(
      "INVALID_TIME",
    );
  });

  it("rejects an invalid configuration", () => {
    expect(
      errorCodeOf(() => planSweep(createTestConfig({ speedMmPerS: 0 }), undefined, ORIGIN)),
    ).toBe("INVALID_CONFIG");
  });

  it("rejects a sample function that returns the wrong number of values", () => {
    const short = createTestConfig({ sample: (t0, count) => testSampler(t0, count - 1) });
    expect(errorCodeOf(() => planSweep(short, stateAt(ORIGIN), ORIGIN + 400))).toBe(
      "INVALID_SAMPLES",
    );
  });

  it("rejects a sample function that returns a value that is not finite", () => {
    const broken = createTestConfig({
      sample: (t0, count) =>
        testSampler(t0, count).map((value, index) => (index === 3 ? Number.NaN : value)),
    });
    expect(errorCodeOf(() => planSweep(broken, undefined, ORIGIN + 400))).toBe("INVALID_SAMPLES");
    const unbounded = createTestConfig({
      sample: (t0, count) => testSampler(t0, count).map(() => Infinity),
    });
    expect(errorCodeOf(() => planSweep(unbounded, undefined, ORIGIN + 400))).toBe(
      "INVALID_SAMPLES",
    );
  });
});

describe("what the sweep leaves on the canvas", () => {
  /** Backing px per logical px of the test surface (stage 1.25 x ratio 1.2). */
  const SCALE = 1.5;

  function hasPixelsInColumns(rows: readonly string[], from: number, to: number): boolean {
    return rows.some((row) => row.slice(from, to).includes("#"));
  }

  it("L15-SCR-005 leaves the gap ahead of the write point empty and the old sweep beyond it", () => {
    const surface = renderFrames(createTestConfig(), evenFrames(ORIGIN, ORIGIN + 5500, 16));
    const rows = surface.rows();
    // Write point at 75 px; the gap spans 75..83 px, and the cap of the newest segment reaches 76 px.
    expect(hasPixelsInColumns(rows, 78 * SCALE, 83 * SCALE)).toBe(false);
    expect(hasPixelsInColumns(rows, 20 * SCALE, 74 * SCALE)).toBe(true);
    expect(hasPixelsInColumns(rows, 85 * SCALE, 190 * SCALE)).toBe(true);
  });

  it("L15-SCR-005 moves the gap round the right edge to the left edge", () => {
    const surface = renderFrames(createTestConfig(), evenFrames(ORIGIN, ORIGIN + 4000 + 3940, 16));
    const rows = surface.rows();
    // Write point at 197 px: the gap covers 197..200 and 0..5 px; the trace of this sweep begins after it.
    expect(hasPixelsInColumns(rows, 0, 4 * SCALE)).toBe(false);
    expect(hasPixelsInColumns(rows, 20 * SCALE, 190 * SCALE)).toBe(true);
  });

  it("draws the same pixels each time for the same time", () => {
    const times = evenFrames(ORIGIN, ORIGIN + 3000, 16);
    expect(renderFrames(createTestConfig(), times).rows()).toEqual(
      renderFrames(createTestConfig(), times).rows(),
    );
  });
});
