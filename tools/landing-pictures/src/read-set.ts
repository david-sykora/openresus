import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { describeBytes } from "./picture-check.js";
import { PICTURE_EXTENSION } from "./picture-set.js";

import type { PictureInfo } from "./picture-check.js";

/**
 * Reads the pictures of a folder: every `.webp` file with its size in bytes and pixels, sorted by
 * name. Other files are ignored.
 *
 * @throws {LandingPicturesError} When a `.webp` file is not a WebP image.
 */
export async function readSet(directory: string): Promise<readonly PictureInfo[]> {
  const names = (await readdir(directory)).filter((name) => name.endsWith(PICTURE_EXTENSION));
  const infos = await Promise.all(
    names.map(async (fileName): Promise<PictureInfo> => {
      return describeBytes(fileName, await readFile(join(directory, fileName)));
    }),
  );
  return infos.sort((a, b) => a.fileName.localeCompare(b.fileName));
}
