import { describe, expect, it } from "vitest";

import { ECG12_CELLS, ECG12_DOT_PITCH_PX } from "./ecg12-layout.js";
import { COVER_AHEAD_MS, erasedAfterMs, noSignalRuns } from "./ecg12-overlay.js";
import { ecg12SweepConfigOf } from "./ecg12-sweep.js";

import type { ColumnRun } from "./ecg12-overlay.js";

const [cell] = ECG12_CELLS;
if (cell === undefined) {
  throw new Error("The grid has no cell");
}

const SWEEP = ecg12SweepConfigOf(
  cell,
  { previewStartMs: 0, gain: 1, palette: "inverted" },
  () => [],
);

/** The first column of every dot, in px from the left edge of the trace area. */
function dotColumns(dots: readonly ColumnRun[]): number[] {
  return dots.flatMap((run) =>
    Array.from({ length: run.width }, (_unused, offset) => run.x - SWEEP.rect.x + offset),
  );
}

describe("the no-signal line on the sweep", () => {
  it("C3-L12-019 draws 2 px dots and 2 px gaps from the first column of the stretch to the write point", () => {
    const { dots } = noSignalRuns(SWEEP, [{ fromMs: 0, toMs: 5000 }], 5000);
    expect(dots[0]).toEqual({ x: SWEEP.rect.x, width: 2 });
    expect(dots[1]).toEqual({ x: SWEEP.rect.x + ECG12_DOT_PITCH_PX, width: 2 });
    const columns = dotColumns(dots);
    expect(Math.max(...columns)).toBeLessThan(Math.floor(5000 * 0.023_391_8));
    columns.forEach((column) => {
      expect(column % ECG12_DOT_PITCH_PX).toBeLessThan(2);
    });
  });

  it("C3-L12-019 covers the solid line of the sweep up to the column after the write point and a tick ahead of it", () => {
    const { cover } = noSignalRuns(SWEEP, [{ fromMs: 0, toMs: 5000 }], 5000);
    expect(cover).toEqual([{ x: SWEEP.rect.x, width: Math.ceil(5000 * 0.023_391_8) }]);
    const open = noSignalRuns(SWEEP, [{ fromMs: 0, toMs: 60_000 }], 5000).cover;
    expect(open[0]?.width).toBe(Math.ceil((5000 + COVER_AHEAD_MS) * 0.023_391_8));
  });

  it("C3-L12-019 puts the dots on the grid of the sweep, whatever the start of the stretch the caller knows: the same columns for a stretch that is cut later", () => {
    const now = 14_000;
    const whole = noSignalRuns(SWEEP, [{ fromMs: 2000, toMs: now }], now).dots;
    const cut = noSignalRuns(SWEEP, [{ fromMs: 4500, toMs: now }], now).dots;
    const wholeColumns = dotColumns(whole);
    const cutColumns = dotColumns(cut);
    expect(cutColumns.length).toBeGreaterThan(0);
    expect(wholeColumns).toEqual(expect.arrayContaining(cutColumns));
    expect(noSignalRuns(SWEEP, [{ fromMs: 2000, toMs: 4000 }], 4000).dots.at(0)?.x).toBe(
      SWEEP.rect.x + 48,
    );
  });

  it("C3-L12-020 keeps the phase of the dots while the erase gap cuts the stretch at the left and splits a run where the sweep wraps", () => {
    const now = 12_000;
    const { dots } = noSignalRuns(SWEEP, [{ fromMs: 0, toMs: now }], now);
    expect(Math.min(...dotColumns(dots))).toBeGreaterThanOrEqual(0);
    expect(dotColumns(dots).every((column) => column < SWEEP.rect.width)).toBe(true);
    const head = Math.floor((now * 0.023_391_8) % SWEEP.rect.width);
    const behind = dotColumns(dots).filter((column) => column < head);
    expect(behind.length).toBeGreaterThan(0);
    dots.forEach((run) => {
      expect(run.width).toBeLessThanOrEqual(2);
    });
  });

  it("C3-L12-019 shows nothing of a stretch that was erased, has not begun or is empty", () => {
    const now = 30_000;
    expect(noSignalRuns(SWEEP, [{ fromMs: 0, toMs: 1000 }], now)).toEqual({ cover: [], dots: [] });
    expect(noSignalRuns(SWEEP, [{ fromMs: 31_000, toMs: 32_000 }], now)).toEqual({
      cover: [],
      dots: [],
    });
    expect(noSignalRuns(SWEEP, [], now)).toEqual({ cover: [], dots: [] });
    expect(erasedAfterMs(SWEEP)).toBeCloseTo(9105, -1);
  });
});
