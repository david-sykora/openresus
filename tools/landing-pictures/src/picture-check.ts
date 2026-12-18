import { webpDimensions, webpHasAlpha } from "./image-header.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

import type { PictureSpec } from "./picture-set.js";

/** What the tool knows about one file of the set. */
export interface PictureInfo {
  readonly fileName: string;
  readonly bytes: number;
  readonly width: number;
  readonly height: number;
  /** Whether the file has an alpha channel. */
  readonly alpha: boolean;
}

/** Reads the facts of a WebP file; `fileName` names it in the result. */
export function describeBytes(fileName: string, bytes: Uint8Array): PictureInfo {
  const { width, height } = webpDimensions(bytes);
  return { fileName, bytes: bytes.length, width, height, alpha: webpHasAlpha(bytes) };
}

/**
 * Checks the facts of a file against its place in the set: the exact width, for a view
 * the exact 16 to 10 height (16 to 9 for the screen of a screen device), and at most the bytes the width allows.
 *
 * @throws {LandingPicturesError} When the file breaks a limit.
 */
export function checkInfo(spec: PictureSpec, info: PictureInfo): PictureInfo {
  if (info.width !== spec.width) {
    throw new LandingPicturesError(
      `${spec.fileName} is ${String(info.width)} px wide, it must be ${String(spec.width)}.`,
    );
  }
  if (spec.height !== undefined && info.height !== spec.height) {
    throw new LandingPicturesError(
      `${spec.fileName} is ${String(info.height)} px high, it must be ${String(spec.height)}.`,
    );
  }
  if (info.bytes > spec.maxBytes) {
    throw new LandingPicturesError(
      `${spec.fileName} is ${String(info.bytes)} bytes, the limit is ${String(spec.maxBytes)}.`,
    );
  }
  return info;
}

/**
 * Checks the bytes of a picture against the limits of the set.
 *
 * @returns The facts about the file.
 * @throws {LandingPicturesError} When the file is not WebP or breaks a limit.
 */
export function checkPicture(spec: PictureSpec, bytes: Uint8Array): PictureInfo {
  return checkInfo(spec, describeBytes(spec.fileName, bytes));
}
