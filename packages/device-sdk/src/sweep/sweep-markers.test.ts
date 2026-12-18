import { describe, expect, it, vi } from "vitest";

import { planSweep } from "./plan-sweep.js";
import { SweepError } from "./sweep-error.js";
import {
  UNIT_FACTORS,
  createTestConfig,
  flatSampler,
  markerSourceOf,
  renderFrames,
} from "./sweep-fixtures.test-support.js";
import { markerDelayMs } from "./sweep-markers.js";

import type {
  FillCommand,
  SweepConfig,
  SweepGlyph,
  SweepMarker,
  SweepMarkerSource,
  SweepSampler,
  SweepState,
} from "./sweep-types.js";

/**
 * The test channel: origin 1000 ms, 0.05 px per ms (a sweep of 4000 ms), the
 * rectangle at (10, 20) 200 px wide, the baseline at y = 50, an erase gap of
 * 8 px. A marker at `AT` sits 100 px into the sweep, at x = 110 (column 100).
 */
const ORIGIN = 1000;
const AT = ORIGIN + 2000;
const GREEN = "#00ff00";
/** The test channel draws a marker this long after its time: (8 + 2 * 2) px / 0.05 px per ms + 4 ms. */
const DELAY = 244;
/** A time at which a marker at `AT` has been drawn. */
const SHOWN = AT + DELAY + 100;
const TRIANGLE: SweepGlyph = {
  kind: "triangleDown",
  widthPx: 6,
  heightPx: 4,
  offsetAboveTracePx: 2,
};
const PACE_LINE: SweepGlyph = { kind: "verticalLine", heightPx: 10, centredOnTrace: false };
const CENTRED_LINE: SweepGlyph = { kind: "verticalLine", heightPx: 10, centredOnTrace: true };
const BAR: SweepGlyph = { kind: "bar", widthPx: 8, heightPx: 3 };

function marker(atMs: number, glyph: SweepGlyph): SweepMarker {
  return { atMs, glyph, colour: GREEN };
}

function markedConfig(
  markers: readonly SweepMarker[],
  overrides: Partial<SweepConfig> = {},
): SweepConfig {
  return createTestConfig({ sample: flatSampler, markers: markerSourceOf(markers), ...overrides });
}

function fillsOf(
  config: SweepConfig,
  previous: SweepState | undefined,
  nowMs: number,
): readonly FillCommand[] {
  return planSweep(config, previous, nowMs).commands.filter(
    (command): command is FillCommand => command.kind === "fill",
  );
}

function codeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test only needs the error code; anything that is not a SweepError is a failure.
    return error instanceof SweepError ? error.code : "NOT_A_SWEEP_ERROR";
  }
  return undefined;
}

/** A rectangle of the played sweep in backing px: rows `top..bottom-1`, columns `left..right-1`. */
interface LookArea {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Columns `left..right-1` of the rows `top..bottom-1` of a sweep played through the given frames. */
function look(config: SweepConfig, times: readonly number[], area: LookArea): string[] {
  return renderFrames(config, times, UNIT_FACTORS)
    .rows()
    .slice(area.top, area.bottom)
    .map((row) => row.slice(area.left, area.right));
}

/** A row of 30 pixels: `gap` clear ones, then `set` set ones. */
function pixels(gap: number, set: number): string {
  return ".".repeat(gap) + "#".repeat(set) + ".".repeat(30 - gap - set);
}

const AROUND_X100 = { top: 20, bottom: 36, left: 85, right: 115 };

describe("sweep markers: glyphs", () => {
  it("draws a down-pointing triangle, centred on the marker, with its tip above the trace", () => {
    const rows = look(markedConfig([marker(AT, TRIANGLE)]), [ORIGIN, AT + 1000], AROUND_X100);
    // Base 6 px wide at columns 97..102 (window 12..17), rows 24..26; the flat trace is rows 29 and 30.
    expect(rows).toEqual([
      pixels(30, 0),
      pixels(30, 0),
      pixels(30, 0),
      pixels(30, 0),
      pixels(12, 6),
      pixels(13, 4),
      pixels(14, 2),
      pixels(30, 0),
      pixels(30, 0),
      pixels(0, 30),
      pixels(0, 30),
      pixels(30, 0),
      pixels(30, 0),
      pixels(30, 0),
      pixels(30, 0),
      pixels(30, 0),
    ]);
  });

  it("draws a pace line one px wide from the baseline upward, whatever the trace does", () => {
    const rows = look(markedConfig([marker(AT, PACE_LINE)]), [ORIGIN, AT + 1000], AROUND_X100);
    // x = 110 is column 100 (window 15), rows 20..29 (y 40..50 up from the baseline y = 50).
    expect(rows.slice(0, 9)).toEqual(Array.from({ length: 9 }, () => pixels(15, 1)));
    expect(rows[9]).toBe(pixels(0, 30));
    expect(rows[10]).toBe(pixels(0, 30));
    expect(rows[11]).toBe(pixels(30, 0));
  });

  it("fills a polygon in the colour of the marker for every glyph kind", () => {
    const config = markedConfig([
      marker(AT, TRIANGLE),
      marker(AT + 20, PACE_LINE),
      marker(AT + 40, CENTRED_LINE),
      marker(AT + 60, BAR),
    ]);
    const fills = fillsOf(config, undefined, SHOWN);
    expect(fills.map((fill) => fill.points.length)).toEqual([3, 4, 4, 4]);
    expect(fills.every((fill) => fill.colour === GREEN)).toBe(true);
  });

  it("centres a line with centredOnTrace on the trace at the marker's time", () => {
    const [fill] = fillsOf(markedConfig([marker(AT, CENTRED_LINE)]), undefined, SHOWN);
    // The trace is at y = 50, so the 10 px line covers y 45..55 in the column of x = 110.
    expect(fill?.points).toEqual([
      { x: 110, y: 45 },
      { x: 111, y: 45 },
      { x: 111, y: 55 },
      { x: 110, y: 55 },
    ]);
  });

  it("centres a bar on the trace and on the marker's x", () => {
    const [fill] = fillsOf(markedConfig([marker(AT, BAR)]), undefined, SHOWN);
    // 8 px wide: x 106..114; 3 px high: y 49..52 (the bar is centred on y = 50 within a whole px).
    expect(fill?.points).toEqual([
      { x: 106, y: 49 },
      { x: 114, y: 49 },
      { x: 114, y: 52 },
      { x: 106, y: 52 },
    ]);
  });

  it("snaps a glyph to whole px, rounding the left edge down", () => {
    const [fill] = fillsOf(markedConfig([marker(AT + 30, BAR)]), undefined, SHOWN);
    // 30 ms is 1.5 px: x = 111.5, left edge floor(111.5) - 4 = 107.
    expect(fill?.points[0]?.x).toBe(107);
    expect(fill?.points[1]?.x).toBe(115);
  });

  it("draws the marker with the colour it has", () => {
    const red: SweepMarker = { atMs: AT, glyph: BAR, colour: "#ff0000" };
    const [fill] = fillsOf(markedConfig([red]), undefined, SHOWN);
    expect(fill?.colour).toBe("#ff0000");
  });
});

describe("sweep markers: position on the trace", () => {
  /** A trace of value 0 with one sample of value 1 at the given time. */
  function spikeAt(spikeMs: number): SweepSampler {
    return (t0Ms, count) =>
      Array.from({ length: count }, (_unused, offset) =>
        Math.abs(t0Ms + offset * 4 - spikeMs) < 1 ? 1 : 0,
      );
  }

  function tipY(spikeMs: number): number | undefined {
    const config = markedConfig([marker(AT, TRIANGLE)], { sample: spikeAt(spikeMs) });
    const [fill] = fillsOf(config, undefined, SHOWN);
    return fill?.points[2]?.y;
  }

  it("puts the tip offsetAboveTracePx above the highest trace point within 40 ms after the marker", () => {
    // Value 1 is 12 px above the baseline: y = 38; the tip is 2 px above it.
    expect(tipY(AT + 36)).toBe(36);
    expect(tipY(AT + 40)).toBe(36);
  });

  it("puts the tip above the highest trace point within 40 ms before the marker", () => {
    expect(tipY(AT - 36)).toBe(36);
    expect(tipY(AT - 40)).toBe(36);
  });

  it("ignores a peak more than 40 ms from the marker", () => {
    expect(tipY(AT + 44)).toBe(48);
    expect(tipY(AT - 44)).toBe(48);
  });

  it("follows a trace that is clamped at the top of the channel", () => {
    const config = markedConfig([marker(AT, TRIANGLE)], {
      sample: (_t0Ms, count) => Array.from({ length: count }, () => 100),
    });
    const [fill] = fillsOf(config, undefined, SHOWN);
    // minY = 2 puts the trace at y = 22; the tip is 2 px above that.
    expect(fill?.points[2]?.y).toBe(20);
  });

  it("reads the trace between two samples for a marker that is off the sample grid", () => {
    // A ramp of 0.25 per sample (4 ms): 3 px per sample. The marker is 1 ms after sample k.
    const ramp: SweepSampler = (t0Ms, count) =>
      Array.from({ length: count }, (_unused, offset) => (t0Ms + offset * 4) / 16);
    const config = markedConfig([marker(AT + 1, CENTRED_LINE)], { sample: ramp });
    const [fill] = fillsOf(config, undefined, SHOWN);
    const y = (AT / 16) * -12 + 30 + 20;
    const clamped = Math.min(Math.max(y - 20, 2), 58) + 20;
    expect(clamped).toBe(22);
    expect(fill?.points[0]?.y).toBe(22 - 5);
  });

  it("reads only samples on the sample grid and never before the origin", () => {
    const seen: number[] = [];
    const watching: SweepSampler = (t0Ms, count) => {
      seen.push(t0Ms);
      return flatSampler(t0Ms, count);
    };
    const config = markedConfig([marker(ORIGIN + 10, TRIANGLE)], { sample: watching });
    fillsOf(config, undefined, ORIGIN + 100);
    expect(seen.every((t0Ms) => t0Ms >= ORIGIN && t0Ms % 4 === 0)).toBe(true);
  });
});

describe("sweep markers: when they are drawn", () => {
  it("the marker delay is the width the trace needs to pass a glyph, and at least the 40 ms of the peak window", () => {
    expect(markerDelayMs(createTestConfig())).toBe(DELAY);
    expect(markerDelayMs(createTestConfig({ speedMmPerS: 1000 }))).toBe(40);
  });

  it("asks the source for the markers that became due since the previous frame, and nothing else", () => {
    const source = vi.fn<SweepMarkerSource>(() => []);
    const config = markedConfig([], { markers: source });
    const first = planSweep(config, undefined, ORIGIN + 500);
    planSweep(config, first.state, ORIGIN + 516);
    expect(source).toHaveBeenLastCalledWith(ORIGIN + 500 - DELAY, ORIGIN + 516 - DELAY);
  });

  it("asks for a full redraw only for the last sweep, never before the origin", () => {
    const source = vi.fn<SweepMarkerSource>(() => []);
    const config = markedConfig([], { markers: source });
    planSweep(config, undefined, ORIGIN + 500);
    expect(source).toHaveBeenLastCalledWith(ORIGIN, ORIGIN + 500 - DELAY);
    planSweep(config, undefined, ORIGIN + 9000);
    expect(source).toHaveBeenLastCalledWith(ORIGIN + 9000 - DELAY - 4000, ORIGIN + 9000 - DELAY);
  });

  it("draws a marker once, in the frame that is DELAY after its time, and not before", () => {
    const config = markedConfig([marker(AT, TRIANGLE)]);
    const before = planSweep(config, undefined, AT + DELAY - 16);
    const passing = planSweep(config, before.state, AT + DELAY + 16);
    const after = planSweep(config, passing.state, AT + DELAY + 32);
    expect(fillsOf(config, undefined, AT + DELAY - 16)).toHaveLength(0);
    expect(passing.commands.filter((command) => command.kind === "fill")).toHaveLength(1);
    expect(after.commands.filter((command) => command.kind === "fill")).toHaveLength(0);
  });

  it("a marker whose draw time is exactly a frame boundary is drawn once, by the frame that starts there", () => {
    const config = markedConfig([marker(AT, TRIANGLE)]);
    const ending = planSweep(config, undefined, AT + DELAY);
    const starting = planSweep(config, ending.state, AT + DELAY + 16);
    expect(ending.commands.filter((command) => command.kind === "fill")).toHaveLength(0);
    expect(starting.commands.filter((command) => command.kind === "fill")).toHaveLength(1);
  });

  it("a marker never draws ahead of the sweep position, nor before the trace beside it", () => {
    const config = markedConfig([marker(AT, TRIANGLE)]);
    expect(fillsOf(config, undefined, AT)).toHaveLength(0);
    expect(fillsOf(config, undefined, AT + DELAY - 1)).toHaveLength(0);
    expect(fillsOf(config, undefined, AT - 1000)).toHaveLength(0);
    expect(fillsOf(config, undefined, AT + DELAY + 1)).toHaveLength(1);
  });

  it("never asks the sample function for a time after the frame", () => {
    const latest: number[] = [];
    const watching: SweepSampler = (t0Ms, count) => {
      latest.push(t0Ms + (count - 1) * 4);
      return flatSampler(t0Ms, count);
    };
    const now = AT + DELAY + 1;
    fillsOf(markedConfig([marker(AT, TRIANGLE)], { sample: watching }), undefined, now);
    expect(Math.max(...latest)).toBeLessThanOrEqual(now);
  });

  it("does not draw markers before the sweep start", () => {
    const config = markedConfig([marker(ORIGIN - 100, TRIANGLE), marker(ORIGIN, TRIANGLE)]);
    expect(fillsOf(config, undefined, ORIGIN + 1000)).toHaveLength(1);
    // The marker at the origin is cut by the left edge: only its right half is on the canvas.
    const rows = look(config, [ORIGIN + 1000], { top: 24, bottom: 25, left: 0, right: 8 });
    expect(rows).toEqual(["###....."]);
  });

  it("does not draw a marker of an earlier sweep than the one the erase bar left", () => {
    const config = markedConfig([marker(AT, TRIANGLE)]);
    // Two sweeps and a bit later the marker is 8000 ms old and gone.
    expect(fillsOf(config, undefined, AT + 9000)).toHaveLength(0);
  });

  it("draws nothing for a disconnected channel and does not ask the source", () => {
    const source = vi.fn<SweepMarkerSource>(() => []);
    const config = markedConfig([], { markers: source, disconnected: true });
    planSweep(config, undefined, AT + DELAY);
    expect(source).not.toHaveBeenCalled();
  });
});

describe("sweep markers: erase", () => {
  const PIXELS = { top: 20, bottom: 28, left: 85, right: 115 };

  it("the erase bar removes a marker with the trace on the next sweep", () => {
    const config = markedConfig([marker(AT, TRIANGLE)]);
    const drawn = look(config, [ORIGIN, AT + 100, AT + 1000], PIXELS);
    expect(drawn.join("")).toContain("#");
    // One sweep later the write point is at column 150 (x = 160); the bar front is at 158 > 103.
    const erased = look(config, [ORIGIN, AT + 100, AT + 1000, AT + 4000], PIXELS);
    expect(erased.join("")).not.toContain("#");
  });

  it("the bar cuts a marker column by column while it passes", () => {
    const config = markedConfig([marker(AT, TRIANGLE)]);
    // 5834 ms after the origin the write point is at column 91.7 of the second sweep, the bar front at 99.7.
    const rows = look(config, [ORIGIN, AT + 100, ORIGIN + 5834], {
      top: 24,
      bottom: 27,
      left: 95,
      right: 105,
    });
    // Columns 97..99 of the triangle are cut (the triangle covers 97..102, 98..101 and 99..100).
    expect(rows).toEqual([".....###..", ".....##...", ".....#...."]);
  });
});

describe("sweep markers: edges", () => {
  const ROW_24 = { top: 24, bottom: 25, left: 0, right: 200 };

  it("clips a glyph at the left edge of the rectangle and does not wrap it", () => {
    // 20 ms is 1 px: x = 11, the top row of the triangle covers x 8.4..13.6, so columns 0..3 are on the canvas.
    const [row] = look(
      markedConfig([marker(ORIGIN + 20, TRIANGLE)]),
      [ORIGIN, ORIGIN + 1000],
      ROW_24,
    );
    expect(row).toBe("####" + ".".repeat(196));
  });

  it("clips a glyph at the right edge of the rectangle and does not wrap it", () => {
    // 3980 ms is 199 px: x = 209, the triangle base covers x 206..212, so columns 196..199 are on the canvas.
    const [row] = look(
      markedConfig([marker(ORIGIN + 3980, TRIANGLE)]),
      [ORIGIN, ORIGIN + 4300],
      ROW_24,
    );
    expect(row).toBe(".".repeat(196) + "####");
  });

  it("clips a glyph at the top edge of the rectangle", () => {
    const config = markedConfig([
      marker(AT, { kind: "verticalLine", heightPx: 60, centredOnTrace: false }),
    ]);
    const rows = look(config, [ORIGIN, AT + 1000], { top: 0, bottom: 30, left: 100, right: 101 });
    expect(rows.every((row) => row === "#")).toBe(true);
  });
});

describe("sweep markers: source", () => {
  it("draws the markers of one frame in the order of their times", () => {
    const early = marker(AT, BAR);
    const late = marker(AT + 40, BAR);
    const config = createTestConfig({
      sample: flatSampler,
      markers: () => [late, early],
    });
    const [first, second] = fillsOf(config, undefined, SHOWN);
    expect(first?.points[0]?.x).toBeLessThan(second?.points[0]?.x ?? 0);
  });

  it("rejects a marker the source returns outside the range it was asked for", () => {
    const outside = (atMs: number): SweepConfig =>
      createTestConfig({ sample: flatSampler, markers: () => [marker(atMs, BAR)] });
    const code = (config: SweepConfig): string | undefined =>
      codeOf(() => {
        planSweep(config, undefined, AT + DELAY);
      });
    expect(code(outside(AT))).toBe("INVALID_MARKER");
    expect(code(outside(AT + 1))).toBe("INVALID_MARKER");
    expect(code(outside(ORIGIN - 1))).toBe("INVALID_MARKER");
    expect(code(outside(Number.NaN))).toBe("INVALID_MARKER");
    expect(code(outside(AT - 1))).toBeUndefined();
    expect(code(outside(ORIGIN))).toBeUndefined();
  });

  it("passes on a sample function that answers wrongly while a marker is placed", () => {
    const config = markedConfig([marker(AT, BAR)], { sample: () => [0] });
    expect(
      codeOf(() => {
        planSweep(config, undefined, SHOWN);
      }),
    ).toBe("INVALID_SAMPLES");
  });
});

describe("sweep markers: glyph sizes", () => {
  function codeFor(glyph: SweepGlyph, overrides: Partial<SweepConfig> = {}): string | undefined {
    const config = markedConfig([marker(AT, glyph)], overrides);
    return codeOf(() => {
      planSweep(config, undefined, SHOWN);
    });
  }

  it("accepts only whole px sizes", () => {
    expect(codeFor({ kind: "bar", widthPx: 8, heightPx: 3 })).toBeUndefined();
    expect(codeFor({ kind: "bar", widthPx: 8.5, heightPx: 3 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "bar", widthPx: 8, heightPx: 2.5 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "bar", widthPx: Number.NaN, heightPx: 3 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "verticalLine", heightPx: 10.5, centredOnTrace: true })).toBe(
      "INVALID_MARKER",
    );
  });

  it("needs a width and height of at least one px and an offset of zero or more", () => {
    expect(codeFor({ kind: "bar", widthPx: 1, heightPx: 1 })).toBeUndefined();
    expect(codeFor({ kind: "bar", widthPx: 0, heightPx: 3 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "bar", widthPx: 8, heightPx: 0 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "verticalLine", heightPx: 0, centredOnTrace: false })).toBe(
      "INVALID_MARKER",
    );
    const triangle = { kind: "triangleDown", widthPx: 6, heightPx: 4 } as const;
    expect(codeFor({ ...triangle, offsetAboveTracePx: 0 })).toBeUndefined();
    expect(codeFor({ ...triangle, offsetAboveTracePx: -1 })).toBe("INVALID_MARKER");
    expect(codeFor({ ...triangle, offsetAboveTracePx: 0.5 })).toBe("INVALID_MARKER");
  });

  it("requires the half-width of a glyph to be smaller than the erase gap", () => {
    // The gap is 8 px: a width of 15 has a half-width of 7.5, a width of 16 has 8.
    expect(codeFor({ kind: "bar", widthPx: 15, heightPx: 3 })).toBeUndefined();
    expect(codeFor({ kind: "bar", widthPx: 16, heightPx: 3 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "bar", widthPx: 17, heightPx: 3 })).toBe("INVALID_MARKER");
    expect(codeFor({ kind: "triangleDown", widthPx: 16, heightPx: 4, offsetAboveTracePx: 0 })).toBe(
      "INVALID_MARKER",
    );
    expect(codeFor({ kind: "bar", widthPx: 16, heightPx: 3 }, { eraseGapPx: 8.5 })).toBeUndefined();
    expect(codeFor({ kind: "bar", widthPx: 17, heightPx: 3 }, { eraseGapPx: 8.5 })).toBe(
      "INVALID_MARKER",
    );
  });

  it("counts a glyph that is snapped to whole px as far as it reaches", () => {
    // Half-width 7.5 is below 7.6, but the snapped glyph reaches 8 px from its anchor.
    expect(codeFor({ kind: "bar", widthPx: 15, heightPx: 3 }, { eraseGapPx: 7.6 })).toBe(
      "INVALID_MARKER",
    );
  });

  it("lets a vertical line (one px wide) pass any erase gap that is wider than a px", () => {
    expect(codeFor(PACE_LINE, { eraseGapPx: 4.01 })).toBeUndefined();
    expect(codeFor(PACE_LINE, { eraseGapPx: 0.9, lineWidth: 0.4 })).toBe("INVALID_MARKER");
  });
});

describe("sweep markers: channels without markers", () => {
  it("draws the trace alone when the channel has no marker source", () => {
    const plain = createTestConfig();
    const empty = createTestConfig({ markers: () => [] });
    const times = [ORIGIN, ORIGIN + 16, ORIGIN + 1500, ORIGIN + 4010, ORIGIN + 9000];
    let plainState: SweepState | undefined;
    let emptyState: SweepState | undefined;
    for (const time of times) {
      const plainPlan = planSweep(plain, plainState, time);
      const emptyPlan = planSweep(empty, emptyState, time);
      expect(emptyPlan).toEqual(plainPlan);
      expect(plainPlan.commands.some((command) => command.kind === "fill")).toBe(false);
      plainState = plainPlan.state;
      emptyState = emptyPlan.state;
    }
  });
});
