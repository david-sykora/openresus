import { satisfies, validRange } from "semver";
import { z } from "zod";

import { parseJsonWithSchema } from "./json-file.js";

/** Location of the exceptions file, relative to the repository root. */
export const EXCEPTIONS_PATH = "tools/license-check/exceptions.json";

const exceptionSchema = z
  .object({
    name: z.string().min(1),
    versionRange: z
      .string()
      .min(1)
      .refine((range) => validRange(range) !== null, "must be a valid semver range"),
    license: z.string().min(1),
    reason: z.string().min(1),
  })
  .strict();

const exceptionsSchema = z
  .object({
    $comment: z.string().optional(),
    exceptions: z.array(exceptionSchema),
  })
  .strict();

/**
 * An approved exception: the package `name` in `versionRange` is accepted
 * although its reported `license` is not on the allow list.
 */
export type LicenceException = z.output<typeof exceptionSchema>;

/** The identity of an installed package version, as far as exceptions are concerned. */
export interface PackageIdentity {
  readonly name: string;
  readonly version: string;
  readonly license: string;
}

/** Parses and validates the exceptions file. Throws `LicenseCheckError` when invalid. */
export function parseExceptions(source: string, text: string): readonly LicenceException[] {
  return parseJsonWithSchema(source, text, exceptionsSchema).exceptions;
}

/**
 * True when the exception covers the package: same name, version inside the
 * range and exactly the licence string the exception was written for, so a
 * licence change invalidates the exception.
 */
export function exceptionApplies(exception: LicenceException, pkg: PackageIdentity): boolean {
  return (
    exception.name === pkg.name &&
    exception.license === pkg.license &&
    satisfies(pkg.version, exception.versionRange, { includePrerelease: true })
  );
}
