import { SweepError } from "./sweep-error.js";

import type {
  DashPattern,
  SweepBaselineStyle,
  SweepConfig,
  SweepGlyph,
  SweepMarker,
} from "./sweep-types.js";

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function fail(message: string): never {
  throw new SweepError("INVALID_CONFIG", message);
}

function assertRect(config: SweepConfig): void {
  const { x, y, width, height } = config.rect;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !isPositive(width) || !isPositive(height)) {
    fail(
      `The sweep rectangle needs a finite position and a positive size, got ${JSON.stringify(config.rect)}`,
    );
  }
}

function assertMapping(config: SweepConfig): void {
  const { gainPxPerUnit, baselineY, minY, maxY } = config.mapping;
  if (![gainPxPerUnit, baselineY, minY, maxY].every((value) => Number.isFinite(value))) {
    fail("The value mapping needs finite gain, baseline and clamp values");
  }
  if (minY > maxY) {
    fail(`The value mapping clamp is empty: minY ${String(minY)} is below maxY ${String(maxY)}`);
  }
}

function assertDash(dash: DashPattern): void {
  if (!isPositive(dash.dashPx) || !isPositive(dash.gapPx)) {
    fail(`A dash pattern needs a positive dash and gap, got ${JSON.stringify(dash)}`);
  }
}

function assertBaseline(baseline: SweepBaselineStyle): void {
  assertDash(baseline.dash);
  if (!isPositive(baseline.lineWidth)) {
    fail(`The baseline line width must be positive, got ${String(baseline.lineWidth)}`);
  }
}

/**
 * Checks a sweep configuration.
 *
 * @throws SweepError `INVALID_CONFIG` when a value is out of range: a size,
 *   speed, scale, rate or line width that is not positive and finite, an empty
 *   clamp range, a dash pattern that is not positive, or an erase gap that is
 *   not larger than twice the line width and smaller than the rectangle width.
 */
export function assertSweepConfig(config: SweepConfig): void {
  assertRect(config);
  assertMapping(config);
  assertBaseline(config.baseline);
  const positives = [config.pxPerMm, config.speedMmPerS, config.sampleRateHz, config.lineWidth];
  if (!positives.every((value) => isPositive(value))) {
    fail("pxPerMm, speedMmPerS, sampleRateHz and lineWidth must be positive and finite");
  }
  if (!Number.isFinite(config.originMs)) {
    fail("originMs must be finite");
  }
  if (!(config.eraseGapPx > 2 * config.lineWidth) || !(config.eraseGapPx < config.rect.width)) {
    fail(
      `The erase gap must be wider than twice the line width and narrower than the rectangle, got ${String(config.eraseGapPx)}`,
    );
  }
}

/**
 * Checks that a time is a finite number.
 *
 * @throws SweepError `INVALID_TIME` when it is not.
 */
export function assertTime(nowMs: number): void {
  if (!Number.isFinite(nowMs)) {
    throw new SweepError("INVALID_TIME", `A sweep time must be finite, got ${String(nowMs)}`);
  }
}

function failMarker(message: string): never {
  throw new SweepError("INVALID_MARKER", message);
}

function isWhole(value: number, minimum: number): boolean {
  return Number.isInteger(value) && value >= minimum;
}

/** Width of the drawn glyph in whole logical px (a vertical line is one px wide). */
export function glyphWidthPx(glyph: SweepGlyph): number {
  return glyph.kind === "verticalLine" ? 1 : glyph.widthPx;
}

function assertGlyphSizes(glyph: SweepGlyph): void {
  const sizes =
    glyph.kind === "bar" || glyph.kind === "triangleDown"
      ? [glyph.widthPx, glyph.heightPx]
      : [glyph.heightPx];
  const offsetFits = glyph.kind !== "triangleDown" || isWhole(glyph.offsetAboveTracePx, 0);
  if (!sizes.every((size) => isWhole(size, 1)) || !offsetFits) {
    failMarker(
      `A glyph needs whole px sizes (width and height 1 or more, offset 0 or more), got ${JSON.stringify(glyph)}`,
    );
  }
}

/**
 * Checks one marker the source returned for the range `fromMs <= atMs < toMs`.
 * A glyph is at most as far right of its anchor as `ceil(width / 2)` whole px
 * (it is snapped to whole px, rounding down). Its half-width must be smaller
 * than `eraseGapPx`, so it never reaches the trace of the next sweep, which
 * starts `eraseGapPx` ahead of the write point.
 *
 * @throws SweepError `INVALID_MARKER` when the time is not in the range, a size
 *   is not a whole px count, or the glyph is too wide for the erase gap.
 */
export function assertMarker(
  config: SweepConfig,
  marker: SweepMarker,
  fromMs: number,
  toMs: number,
): void {
  if (!(marker.atMs >= fromMs && marker.atMs < toMs)) {
    failMarker(
      `A marker at ${String(marker.atMs)} ms is outside the asked range ${String(fromMs)}..${String(toMs)} ms`,
    );
  }
  assertGlyphSizes(marker.glyph);
  const width = glyphWidthPx(marker.glyph);
  if (!(width / 2 < config.eraseGapPx && Math.ceil(width / 2) <= config.eraseGapPx)) {
    failMarker(
      `The half-width of a ${marker.glyph.kind} glyph, ${String(width / 2)} px, must be smaller than the erase gap ${String(config.eraseGapPx)} px`,
    );
  }
}
