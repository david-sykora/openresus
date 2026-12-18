import { describe, expect, it } from "vitest";

import {
  CALIBRATION_AREA_MM,
  HEADER_HEIGHT_MM,
  MIN_STAGE_MARGIN_PX,
  PX_PER_MM,
  PX_PER_SAMPLE,
  ROW_PITCH_MM,
  SHEET_SIZE,
  TRACE_START_X,
  calibrationPath,
  columnMarkXs,
  gridPaths,
  rowBaselineY,
  sampleX,
  sheetCells,
  sheetPlacement,
  splitCell,
  tracePath,
} from "./sheet-geometry.js";

const STAGE = { width: 1920, height: 1080 } as const;

describe("sheet geometry", () => {
  it("TL-03 draws at 7 px per mm: 260 x 132 mm, a header band of 12 mm above four rows of 30 mm", () => {
    expect(PX_PER_MM).toBe(7);
    expect(SHEET_SIZE).toEqual({ width: 1820, height: 924 });
    expect(HEADER_HEIGHT_MM * PX_PER_MM).toBe(84);
    expect(ROW_PITCH_MM * PX_PER_MM).toBe(210);
    expect([0, 1, 2, 3].map(rowBaselineY)).toEqual([189, 399, 609, 819]);
  });

  it("TL-03 centres the sheet in the 1920 x 1080 stage with at least 20 px to every edge", () => {
    const place = sheetPlacement(STAGE);
    expect(place).toEqual({ x: 50, y: 78, width: 1820, height: 924 });
    expect(place.x).toBeGreaterThanOrEqual(MIN_STAGE_MARGIN_PX);
    expect(place.y).toBeGreaterThanOrEqual(MIN_STAGE_MARGIN_PX);
    expect(STAGE.width - (place.x + place.width)).toBeGreaterThanOrEqual(MIN_STAGE_MARGIN_PX);
    expect(STAGE.height - (place.y + place.height)).toBeGreaterThanOrEqual(MIN_STAGE_MARGIN_PX);
  });

  it("TL-05 25 mm/s and 10 mm/mV: 0.35 px per sample at 500 Hz, the trace of a window ends at the sheet edge", () => {
    expect(PX_PER_SAMPLE).toBeCloseTo(0.35, 12);
    expect(TRACE_START_X).toBe(CALIBRATION_AREA_MM * PX_PER_MM);
    expect(TRACE_START_X + 5000 * PX_PER_SAMPLE).toBeCloseTo(SHEET_SIZE.width, 9);
  });

  it("TL-05 has three rows of four 2.5 s cells, each the consecutive quarter of the window, and a lead II strip of 10 s", () => {
    const cells = sheetCells();
    expect(cells.map((cell) => cell.lead)).toEqual([
      ...["I", "aVR", "V1", "V4"],
      ...["II", "aVL", "V2", "V5"],
      ...["III", "aVF", "V3", "V6"],
      "II",
    ]);
    expect(cells.slice(0, 4).map((cell) => [cell.firstSample, cell.endSample])).toEqual([
      [0, 1250],
      [1250, 2500],
      [2500, 3750],
      [3750, 5000],
    ]);
    const strip = cells.at(-1);
    expect([strip?.row, strip?.firstSample, strip?.endSample, strip?.x]).toEqual([3, 0, 5000, 70]);
    expect(cells.slice(0, 12).map((cell) => cell.row)).toEqual([
      0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
    ]);
    expect(cells[1]?.x).toBeCloseTo(70 + 437.5, 9);
  });

  it("TL-05 puts a short mark between the columns, 4 mm high", () => {
    expect(columnMarkXs()).toEqual([507.5, 945, 1382.5]);
  });

  it("TL-05 draws the calibration pulse of 1 mV (70 px) and 200 ms (35 px) at the start of each row", () => {
    expect(calibrationPath(0)).toBe("M7 189L14 189L14 119L49 119L49 189L63 189");
    expect(calibrationPath(3)).toBe("M7 819L14 819L14 749L49 749L49 819L63 819");
  });

  it("TL-04 draws grid lines every 1 mm and every 5 mm below the header only", () => {
    const grid = gridPaths();
    expect(grid.minor.match(/V924/g)).toHaveLength(261);
    expect(grid.minor.match(/H1820/g)).toHaveLength(121);
    expect(grid.major.match(/V924/g)).toHaveLength(53);
    expect(grid.major.match(/H1820/g)).toHaveLength(25);
    expect(grid.minor.startsWith("M0 84V924")).toBe(true);
    expect(grid.minor).toContain("M7 84V924");
    expect(grid.major).toContain("M35 84V924");
    expect(grid.major).not.toContain("M7 84V924");
  });

  it("TL-05 draws millivolts at 70 px per mV from the baseline and one sample per 0.35 px", () => {
    const [first] = sheetCells();
    if (first === undefined) {
      throw new Error("No cell");
    }
    const path = tracePath(Float32Array.from([0, 1, -0.5]), first, { first: 0, end: 3 });
    expect(path).toBe("M70 189L70.35 119L70.7 224");
    expect(tracePath(Float32Array.from([0]), first, { first: 0, end: 0 })).toBe("");
    expect(sampleX(first, 1250)).toBe(507.5);
  });
});

describe("cells with a lead off", () => {
  const cell = sheetCells()[3];
  if (cell === undefined) {
    throw new Error("No cell");
  }
  const T0 = 20_000;

  it("TL-08 splits a cell into the traced stretches and the dashed one", () => {
    // The V4 cell shows 7.5 s to 10 s: 27 500 ms to 30 000 ms. Off from 28 000 ms to 29 000 ms.
    const runs = splitCell(cell, [{ fromMs: 28_000, toMs: 29_000 }], T0);
    expect(runs.dashes).toEqual([{ first: 4000, end: 4500 }]);
    expect(runs.traces).toEqual([
      { first: 3750, end: 4000 },
      { first: 4500, end: 5000 },
    ]);
  });

  it("TL-08 dashes the whole cell for a lead off over the whole window and nothing for an interval outside the cell", () => {
    expect(splitCell(cell, [{ fromMs: T0, toMs: 30_000 }], T0)).toEqual({
      traces: [],
      dashes: [{ first: 3750, end: 5000 }],
    });
    const outside = splitCell(cell, [{ fromMs: 24_000, toMs: 26_000 }], T0);
    expect(outside.dashes).toEqual([]);
    expect(outside.traces).toEqual([{ first: 3750, end: 5000 }]);
  });

  it("TL-08 sorts intervals and lets overlapping ones count once", () => {
    const runs = splitCell(
      cell,
      [
        { fromMs: 29_000, toMs: 29_500 },
        { fromMs: 28_000, toMs: 28_600 },
        { fromMs: 28_400, toMs: 28_800 },
      ],
      T0,
    );
    expect(runs.traces).toEqual([
      { first: 3750, end: 4000 },
      { first: 4400, end: 4500 },
      { first: 4750, end: 5000 },
    ]);
  });
});
