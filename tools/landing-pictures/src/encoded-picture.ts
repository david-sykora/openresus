import { z } from "zod";

import { LandingPicturesError } from "./landing-pictures-error.js";

import type { Dimensions } from "./dimensions.js";
import type { Rgb } from "./key-colour.js";

const EncodedSchema = z.object({ base64: z.base64() }).strict();

const MaskSchema = z
  .object({ width: z.number().int().min(1), height: z.number().int().min(1), bytes: z.base64() })
  .strict();

const ChannelSchema = z.number().int().min(0).max(255);

const CornersSchema = z
  .object({
    corners: z
      .array(z.object({ red: ChannelSchema, green: ChannelSchema, blue: ChannelSchema }).strict())
      .length(4),
  })
  .strict();

const SizeSchema = z
  .object({ width: z.number().int().min(1), height: z.number().int().min(1) })
  .strict();

/** One byte per pixel the browser read from a screenshot, with the size of the screenshot. */
export interface MaskReading {
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8Array;
}

/**
 * Reads what the browser returns for an encoded picture (an external value, TS-61): an object
 * with the WebP file as base64 text.
 *
 * @throws {LandingPicturesError} When the value has another shape or the text is not base64.
 */
export function decodeEncodedPicture(value: unknown): Uint8Array {
  const result = EncodedSchema.safeParse(value);
  if (!result.success) {
    throw new LandingPicturesError("The browser returned no encoded picture.");
  }
  return new Uint8Array(Buffer.from(result.data.base64, "base64"));
}

/**
 * Reads what the browser returns for a channel of a screenshot (TS-61): the alpha channel or the
 * distance to the background colour, its size and one byte per pixel as base64 text.
 *
 * @throws {LandingPicturesError} When the value has another shape or the bytes do not fit the size.
 */
export function decodeMaskReading(value: unknown): MaskReading {
  const result = MaskSchema.safeParse(value);
  if (!result.success) {
    throw new LandingPicturesError("The browser returned no mask of the screenshot.");
  }
  const bytes = new Uint8Array(Buffer.from(result.data.bytes, "base64"));
  if (bytes.length !== result.data.width * result.data.height) {
    throw new LandingPicturesError("The mask of the browser does not fit its size.");
  }
  return { width: result.data.width, height: result.data.height, bytes };
}

/**
 * Reads the average colours of the four corners of a screenshot the browser returns (TS-61).
 *
 * @throws {LandingPicturesError} When the value has another shape.
 */
export function decodeCorners(value: unknown): readonly Rgb[] {
  const result = CornersSchema.safeParse(value);
  if (!result.success) {
    throw new LandingPicturesError("The browser returned no corner colours.");
  }
  return result.data.corners;
}

/** The text the browser gets for a mask: its bytes as base64. */
export function maskArgument(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

/**
 * Reads the size of the picture the browser holds (TS-61).
 *
 * @throws {LandingPicturesError} When the value has another shape.
 */
export function decodeSize(value: unknown): Dimensions {
  const result = SizeSchema.safeParse(value);
  if (!result.success) {
    throw new LandingPicturesError("The browser returned no size of the picture.");
  }
  return result.data;
}
