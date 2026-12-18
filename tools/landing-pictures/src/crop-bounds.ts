import { LandingPicturesError } from "./landing-pictures-error.js";

/** The alpha channel of an image, one byte per pixel, row by row from the top left. */
export interface AlphaMask {
  readonly width: number;
  readonly height: number;
  readonly alpha: Uint8Array;
}

/** A rectangle of pixels: the first column and row it covers and its size. */
export interface PixelBounds {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** A pixel is not transparent when its alpha is at least this value (0 to 255). */
export const OPAQUE_ALPHA_THRESHOLD = 1;

/**
 * The smallest rectangle that holds every pixel that is not transparent. Pixels whose
 * alpha is below `threshold` count as transparent.
 *
 * @param mask - The alpha channel of the captured image.
 * @param threshold - Smallest alpha that counts as a drawn pixel.
 * @returns The bounds, or `undefined` when the whole image is transparent.
 * @throws {LandingPicturesError} When the mask has no pixels or its length is not width times height.
 */
export function opaqueBounds(
  mask: AlphaMask,
  threshold: number = OPAQUE_ALPHA_THRESHOLD,
): PixelBounds | undefined {
  const { width, height, alpha } = mask;
  if (width < 1 || height < 1 || alpha.length !== width * height) {
    throw new LandingPicturesError(
      `The alpha mask of ${String(width)} x ${String(height)} pixels has ${String(alpha.length)} values.`,
    );
  }
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    const row = alpha.subarray(y * width, (y + 1) * width);
    const first = row.findIndex((value) => value >= threshold);
    if (first >= 0) {
      const last = row.findLastIndex((value) => value >= threshold);
      left = Math.min(left, first);
      right = Math.max(right, last);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) {
    return undefined;
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** The bounds of a whole image, for a picture that has no transparent margin to cut. */
export function fullBounds(width: number, height: number): PixelBounds {
  return { left: 0, top: 0, width, height };
}
