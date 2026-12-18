import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { LicenseCheckError } from "../errors.js";

const FONT_LICENCE = join("assets", "fonts", "OFL.txt");

/**
 * Collects the licence texts of the fonts of the devices. Devices share fonts of one release, so
 * the same text is written once.
 *
 * @param devicesDirectory - The folder with one folder per device.
 * @returns The distinct texts, in the order of the device folders.
 * @throws LicenseCheckError when no device has a font licence.
 */
export function collectFontLicences(devicesDirectory: string): string {
  const texts = readdirSync(devicesDirectory)
    .sort()
    .map((device) => join(devicesDirectory, device, FONT_LICENCE))
    .filter((path) => existsSync(path))
    .map((path) => readFileSync(path, "utf8"));
  if (texts.length === 0) {
    throw new LicenseCheckError(`no font licence under ${devicesDirectory}`);
  }
  return [...new Set(texts)].join("\n");
}
