import { z } from "zod";

import { PlaywrightImageCheckError } from "./errors.js";
import { isExactVersion } from "./image-tag.js";

/** Repository-relative path of the root package file that pins the Playwright version. */
export const PACKAGE_PATH = "package.json";

const PLAYWRIGHT_PACKAGE = "@playwright/test";

const DependencyMapSchema = z.looseObject({ [PLAYWRIGHT_PACKAGE]: z.string().optional() });

const PackageSchema = z.looseObject({
  dependencies: DependencyMapSchema.optional(),
  devDependencies: DependencyMapSchema.optional(),
});

/**
 * Reads the version of `@playwright/test` from the root package file.
 *
 * @param packageText - Content of the root `package.json`.
 * @returns The pinned version, for example `1.64.0`.
 * @throws {PlaywrightImageCheckError} when the file is not valid JSON of the expected
 *   shape, when `@playwright/test` is not declared, or when its version is a range.
 */
export function readPlaywrightVersion(packageText: string): string {
  let json: unknown;
  try {
    json = JSON.parse(packageText);
  } catch (error: unknown) {
    // Not JSON: report it as a problem of the file instead of a stack trace.
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new PlaywrightImageCheckError(`${PACKAGE_PATH}: not valid JSON (${reason})`);
  }
  const parsed = PackageSchema.safeParse(json);
  if (!parsed.success) {
    throw new PlaywrightImageCheckError(
      `${PACKAGE_PATH}: unexpected shape of the dependency lists`,
    );
  }
  const version =
    parsed.data.devDependencies?.["@playwright/test"] ??
    parsed.data.dependencies?.["@playwright/test"];
  if (version === undefined) {
    throw new PlaywrightImageCheckError(`${PACKAGE_PATH}: ${PLAYWRIGHT_PACKAGE} is not declared`);
  }
  if (!isExactVersion(version)) {
    throw new PlaywrightImageCheckError(
      `${PACKAGE_PATH}: ${PLAYWRIGHT_PACKAGE} must be pinned to an exact version, found "${version}"`,
    );
  }
  return version;
}
