import { LandingPicturesError } from "./landing-pictures-error.js";

/** A size in pixels. */
export interface Dimensions {
  readonly width: number;
  readonly height: number;
}

/**
 * The size of a picture scaled to `width` pixels, keeping the proportions. The height
 * is rounded to a whole number of at least 1. A picture is never enlarged.
 *
 * @throws {LandingPicturesError} When a side or the width is not a whole number of at least 1, or
 *   when the picture is narrower than the width asked for.
 */
export function scaleToWidth(size: Dimensions, width: number): Dimensions {
  for (const value of [size.width, size.height, width]) {
    if (!Number.isInteger(value) || value < 1) {
      throw new LandingPicturesError(
        `Sizes are whole numbers of at least 1 pixel, got ${String(size.width)} x ${String(size.height)} scaled to ${String(width)}.`,
      );
    }
  }
  if (size.width < width) {
    throw new LandingPicturesError(
      `A picture of ${String(size.width)} px cannot be scaled up to ${String(width)} px.`,
    );
  }
  return { width, height: Math.max(1, Math.round((size.height * width) / size.width)) };
}
