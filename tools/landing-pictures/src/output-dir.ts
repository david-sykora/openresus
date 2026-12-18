import { resolve } from "node:path";

import { z } from "zod";

import { LandingPicturesError } from "./landing-pictures-error.js";

/** Name of the environment variable that moves the output of the tool, for the second run that `compare` reads. */
export const OUTPUT_VARIABLE = "LANDING_PICTURES_OUT";

const OutputSchema = z.string().min(1);

/**
 * The folder the tool writes to: `LANDING_PICTURES_OUT` when it is set, otherwise `fallback`
 * (the committed set). A relative value is resolved against the working directory.
 *
 * @param value - Value of `LANDING_PICTURES_OUT`, `undefined` when it is not set.
 * @param fallback - The folder of the committed set.
 * @throws {LandingPicturesError} When the variable is set to an empty string.
 */
export function resolveOutputDir(value: string | undefined, fallback: string): string {
  if (value === undefined) {
    return fallback;
  }
  const result = OutputSchema.safeParse(value);
  if (!result.success) {
    throw new LandingPicturesError(`${OUTPUT_VARIABLE} must not be empty.`);
  }
  return resolve(result.data);
}
