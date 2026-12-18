import { z } from "zod";

import { LicenseCheckError } from "./errors.js";
import { parseJsonWithSchema } from "./json-file.js";

/** Location of the allow list, relative to the repository root. */
export const ALLOWED_LICENSES_PATH = "tools/license-check/allowed-licenses.json";

const SIMPLE_IDENTIFIER = /^[A-Za-z0-9.+-]+$/;
const RESERVED_WORDS: ReadonlySet<string> = new Set(["AND", "OR", "WITH"]);

const allowedLicensesSchema = z
  .object({
    $comment: z.string().optional(),
    licenses: z.array(
      z
        .string()
        .regex(SIMPLE_IDENTIFIER, "must be a single SPDX licence identifier")
        .refine((id) => !RESERVED_WORDS.has(id), "must not be an SPDX operator"),
    ),
  })
  .strict();

/**
 * Parses the allow list. Returns the identifiers lower-cased, because SPDX
 * identifiers are compared case-insensitively. Throws `LicenseCheckError` for
 * invalid JSON, schema violations, an empty list and duplicates.
 */
export function parseAllowedLicenses(source: string, text: string): ReadonlySet<string> {
  const { licenses } = parseJsonWithSchema(source, text, allowedLicensesSchema);
  if (licenses.length === 0) {
    throw new LicenseCheckError(`${source} must list at least one licence`);
  }
  const normalised = licenses.map((id) => id.toLowerCase());
  const unique = new Set(normalised);
  if (unique.size !== normalised.length) {
    throw new LicenseCheckError(`${source} lists a licence more than once`);
  }
  return unique;
}
