import { LandingPicturesError } from "./landing-pictures-error.js";
import { WEBP_MIN_QUALITY, WEBP_QUALITY } from "./picture-set.js";

/** The step of the quality between two tries. */
export const QUALITY_STEP = 0.025;

/** The qualities to try, from {@link WEBP_QUALITY} down to {@link WEBP_MIN_QUALITY}. */
export function qualityLadder(): readonly number[] {
  const steps = Math.round((WEBP_QUALITY - WEBP_MIN_QUALITY) / QUALITY_STEP);
  return Array.from(
    { length: steps + 1 },
    (_value, index) => Math.round((WEBP_QUALITY - index * QUALITY_STEP) * 1000) / 1000,
  );
}

/** A picture encoded at one quality. */
export interface EncodedPicture {
  readonly quality: number;
  readonly bytes: Uint8Array;
}

/**
 * Encodes a picture at the highest quality of the ladder whose file is at most `maxBytes`:
 * 0.85 first, then lower, never below 0.75. Readable text is the reason for the high start (UI-34).
 *
 * @param encode - Encodes the picture at a quality (the browser, in the tool).
 * @param maxBytes - The limit of the file.
 * @param name - The file name, for the message.
 * @throws {LandingPicturesError} When even the lowest quality is too large; the limit is not relaxed.
 */
export async function encodeWithinLimit(
  encode: (quality: number) => Promise<Uint8Array>,
  maxBytes: number,
  name: string,
): Promise<EncodedPicture> {
  let smallest = Infinity;
  for (const quality of qualityLadder()) {
    // The tries depend on each other (the first one that fits wins), so they run one after another.
    const bytes = await encode(quality);
    if (bytes.length <= maxBytes) {
      return { quality, bytes };
    }
    smallest = Math.min(smallest, bytes.length);
  }
  throw new LandingPicturesError(
    `${name} is ${String(smallest)} bytes at the quality ${String(WEBP_MIN_QUALITY)}, the limit is ${String(maxBytes)}.`,
  );
}
