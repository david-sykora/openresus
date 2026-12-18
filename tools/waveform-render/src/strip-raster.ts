import type { GrayImage } from "./png-encoder.js";

/** Pixels per millimetre of the strips. */
export const PX_PER_MM = 4;

/** Paper speed in millimetres per second (25 mm/s: one big square of 5 mm is 0.2 s). */
export const MM_PER_SECOND = 25;

/** Gain in millimetres per millivolt (10 mm/mV: one big square is 0.5 mV). */
export const MM_PER_MV = 10;

/** Gray values of the picture. */
export const BACKGROUND = 255;
export const MINOR_GRID = 232;
export const MAJOR_GRID = 196;
export const SECOND_MARK = 150;
export const TRACE = 0;

/** Millimetres between thin grid lines, between thick grid lines and between second marks. */
const MINOR_MM = 1;
const MAJOR_MM = 5;
const SECOND_MM = MM_PER_SECOND;

/** Width and height of the image in millimetres. */
export interface PaperSize {
  readonly widthMm: number;
  readonly heightMm: number;
}

/** One lead drawn on the paper. */
export interface Trace {
  /** Voltages in millivolts. */
  readonly samples: Float32Array;
  /** Samples per second. */
  readonly sampleRateHz: number;
  /** Millimetres from the left edge of the paper to the first sample. */
  readonly leftMm: number;
  /** Millimetres from the top edge of the paper to the zero line. */
  readonly baselineMm: number;
  /** Millimetres per unit of the samples ({@link MM_PER_MV} when omitted). */
  readonly mmPerUnit?: number;
}

function gridShade(millimetre: number): number {
  if (millimetre % SECOND_MM === 0) {
    return SECOND_MARK;
  }
  return millimetre % MAJOR_MM === 0 ? MAJOR_GRID : MINOR_GRID;
}

/**
 * Creates the paper: white with a grid of 1 mm lines, heavier every 5 mm and
 * every second.
 *
 * @param size - Size of the paper.
 * @returns The image.
 */
export function createPaper(size: PaperSize): GrayImage {
  const width = size.widthMm * PX_PER_MM;
  const height = size.heightMm * PX_PER_MM;
  const pixels = new Uint8Array(width * height).fill(BACKGROUND);
  for (let column = 0; column < width; column += 1) {
    if (column % (MINOR_MM * PX_PER_MM) === 0) {
      const shade = gridShade(column / PX_PER_MM);
      for (let row = 0; row < height; row += 1) {
        pixels.fill(shade, row * width + column, row * width + column + 1);
      }
    }
  }
  for (let row = 0; row < height; row += 1) {
    if (row % (MINOR_MM * PX_PER_MM) === 0) {
      const shade = gridShade(row / PX_PER_MM);
      for (let column = 0; column < width; column += 1) {
        const index = row * width + column;
        pixels.fill(Math.min(shade, pixels.at(index) ?? BACKGROUND), index, index + 1);
      }
    }
  }
  return { width, height, pixels };
}

/**
 * Sets one pixel to the trace colour; pixels outside the image are ignored.
 *
 * @param image - The paper.
 * @param column - Pixel column.
 * @param row - Pixel row.
 */
export function plotPixel(image: GrayImage, column: number, row: number): void {
  if (column >= 0 && column < image.width && row >= 0 && row < image.height) {
    image.pixels.fill(TRACE, row * image.width + column, row * image.width + column + 1);
  }
}

function plotBrush(image: GrayImage, x: number, y: number): void {
  const column = Math.floor(x);
  const row = Math.floor(y);
  plotPixel(image, column, row);
  plotPixel(image, column + 1, row);
  plotPixel(image, column, row + 1);
  plotPixel(image, column + 1, row + 1);
}

/**
 * Draws a line two pixels thick between two points given in pixels.
 *
 * @param image - The paper.
 * @param from - Start point (column, row).
 * @param to - End point (column, row).
 */
export function drawSegment(
  image: GrayImage,
  from: readonly [number, number],
  to: readonly [number, number],
): void {
  const steps = Math.max(
    1,
    Math.ceil(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) * 2),
  );
  for (let step = 0; step <= steps; step += 1) {
    const share = step / steps;
    plotBrush(image, from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share);
  }
}

/**
 * Draws a signal on the paper: 25 mm/s along the time axis, 10 mm/mV (or the trace's own scale) up, as a
 * line two pixels thick that is clipped at the edges of the image.
 *
 * @param image - The paper; the trace is drawn into it.
 * @param trace - The lead.
 */
export function drawTrace(image: GrayImage, trace: Trace): void {
  const pixelsPerSample = (MM_PER_SECOND * PX_PER_MM) / trace.sampleRateHz;
  const mmPerUnit = trace.mmPerUnit ?? MM_PER_MV;
  const points = Array.from(trace.samples, (voltage, index): readonly [number, number] => [
    trace.leftMm * PX_PER_MM + index * pixelsPerSample,
    (trace.baselineMm - voltage * mmPerUnit) * PX_PER_MM,
  ]);
  for (const [index, point] of points.entries()) {
    const next = points.at(index + 1);
    if (next !== undefined) {
      drawSegment(image, point, next);
    }
  }
}
