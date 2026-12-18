import { PlaywrightImageCheckError } from "./errors.js";
import { WORKFLOW_PATH, readImageVersion } from "./image-tag.js";
import { PACKAGE_PATH, readPlaywrightVersion } from "./package-version.js";

/**
 * Compares the Playwright image tag of the workflow with the pinned
 * `@playwright/test` version.
 *
 * @param workflowText - Content of `.github/workflows/ci.yml`.
 * @param packageText - Content of the root `package.json`.
 * @returns The version both files agree on.
 * @throws {PlaywrightImageCheckError} with a message that names both versions and both files
 *   when they differ, and with a message about the file when one of them cannot be read.
 */
export function checkPlaywrightVersions(workflowText: string, packageText: string): string {
  const imageVersion = readImageVersion(workflowText);
  const packageVersion = readPlaywrightVersion(packageText);
  if (imageVersion !== packageVersion) {
    throw new PlaywrightImageCheckError(
      `the Playwright image in ${WORKFLOW_PATH} is v${imageVersion} but ${PACKAGE_PATH} pins @playwright/test ${packageVersion}; change the image tag and the pin in the same commit`,
    );
  }
  return packageVersion;
}
