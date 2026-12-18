import { computeBackingSize } from "./backing-size.js";
import { drawSweepCommands } from "./draw-commands.js";
import { PixelSurface } from "./pixel-surface.test-support.js";
import { planSweep } from "./plan-sweep.js";

import type { BackingFactors } from "./backing-size.js";
import type {
  SweepConfig,
  SweepMarker,
  SweepMarkerSource,
  SweepSampler,
  SweepState,
} from "./sweep-types.js";

/** A pure test waveform: two sines, so every sample interval looks different. */
export const testSampler: SweepSampler = (t0Ms, count) =>
  Array.from({ length: count }, (_unused, offset) => {
    const t = t0Ms + (offset * 1000) / 250;
    return Math.sin((2 * Math.PI * t) / 700) + 0.4 * Math.sin((2 * Math.PI * t) / 130);
  });

/** A flat trace on the baseline (value 0), so a marker is the only thing that varies. */
export const flatSampler: SweepSampler = (_t0Ms, count) => Array.from({ length: count }, () => 0);

/** A marker source over a fixed list, as the real ones are: the markers of `fromMs <= atMs < toMs`. */
export function markerSourceOf(markers: readonly SweepMarker[]): SweepMarkerSource {
  return (fromMs, toMs) => markers.filter((marker) => marker.atMs >= fromMs && marker.atMs < toMs);
}

/**
 * A small channel for tests: 200 x 60 px at (10, 20), 2 px per mm, 25 mm/s (so
 * 50 px/s and a sweep of 4000 ms), 250 Hz (a sample every 4 ms, 0.2 px), an
 * erase gap of 8 px, a 2 px trace and the origin at 1000 ms.
 */
export function createTestConfig(overrides: Partial<SweepConfig> = {}): SweepConfig {
  return {
    rect: { x: 10, y: 20, width: 200, height: 60 },
    pxPerMm: 2,
    speedMmPerS: 25,
    sampleRateHz: 250,
    sample: testSampler,
    mapping: { gainPxPerUnit: 12, baselineY: 30, minY: 2, maxY: 58 },
    eraseGapPx: 8,
    lineWidth: 2,
    colour: "#00ff00",
    originMs: 1000,
    disconnected: false,
    baseline: { dash: { dashPx: 13, gapPx: 13 }, lineWidth: 1, colour: "#00ff00" },
    ...overrides,
  };
}

/** Stage scale 1.25 x device pixel ratio 1.2 = 1.5 backing px per logical px: a fractional scale on purpose. */
export const TEST_FACTORS: BackingFactors = {
  stageScale: 1.25,
  subStageScale: 1,
  devicePixelRatio: 1.2,
};

/** One backing px per logical px. */
export const UNIT_FACTORS: BackingFactors = {
  stageScale: 1,
  subStageScale: 1,
  devicePixelRatio: 1,
};

/**
 * Plays frames at the given times through the planner and a software canvas
 * (what `SweepCanvas` does on a real canvas) and returns the canvas.
 */
export function renderFrames(
  config: SweepConfig,
  times: readonly number[],
  factors: BackingFactors = TEST_FACTORS,
): PixelSurface {
  const size = computeBackingSize(config.rect, factors);
  const surface = new PixelSurface(size.width, size.height);
  let state: SweepState | undefined;
  for (const nowMs of times) {
    const plan = planSweep(config, state, nowMs);
    drawSweepCommands(surface, plan.commands, {
      rect: config.rect,
      scaleX: size.scaleX,
      scaleY: size.scaleY,
    });
    state = plan.state;
  }
  return surface;
}

/** Times `from, from + step, ...` up to and including `to` (and `to` itself as the last one). */
export function evenFrames(from: number, to: number, step: number): readonly number[] {
  const times: number[] = [];
  for (let time = from; time < to; time += step) {
    times.push(time);
  }
  times.push(to);
  return times;
}
