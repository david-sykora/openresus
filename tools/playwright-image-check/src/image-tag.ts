import { PlaywrightImageCheckError } from "./errors.js";

/** Repository-relative path of the workflow that names the container image. */
export const WORKFLOW_PATH = ".github/workflows/ci.yml";

/** Registry path of the Playwright container image (everything before the tag). */
const IMAGE_REPOSITORY = "mcr.microsoft.com/playwright";

const IMAGE_KEY = "image:";
const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

/** The value of an `image:` line without quotes and trailing comment, `undefined` for any other line. */
function imageValue(line: string): string | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith(IMAGE_KEY)) {
    return undefined;
  }
  const [value = ""] = trimmed.slice(IMAGE_KEY.length).split(" #");
  return value.trim().replace(/^["']|["']$/g, "");
}

/** The version of a tag `v<version>` or `v<version>-<variant>`, `undefined` for any other tag. */
function versionOfTag(tag: string): string | undefined {
  const [head = "", ...variant] = tag.split("-");
  const version = head.slice(1);
  const wellFormed =
    head.startsWith("v") && isExactVersion(version) && variant.every((part) => part.length > 0);
  return wellFormed ? version : undefined;
}

/**
 * Finds the version in the tag of the Playwright container image of the workflow
 * (`image: mcr.microsoft.com/playwright:v<version>-<variant>`). Comment lines
 * are ignored.
 *
 * @param workflowText - Content of the workflow file.
 * @returns The version in the tag, for example `1.64.0`.
 * @throws {PlaywrightImageCheckError} when there is no Playwright image line, when
 *   there is more than one, or when its tag is not `v<version>` followed by an optional variant.
 */
export function readImageVersion(workflowText: string): string {
  const references = workflowText
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .map(imageValue)
    .filter((image): image is string => image?.startsWith(`${IMAGE_REPOSITORY}:`) === true);
  const [reference, ...others] = references;
  if (reference === undefined) {
    throw new PlaywrightImageCheckError(
      `${WORKFLOW_PATH}: no "image: ${IMAGE_REPOSITORY}:v<version>-<variant>" line found`,
    );
  }
  if (others.length > 0) {
    throw new PlaywrightImageCheckError(
      `${WORKFLOW_PATH}: ${String(references.length)} Playwright image lines found, expected exactly one`,
    );
  }
  const tag = reference.slice(IMAGE_REPOSITORY.length + 1);
  const version = versionOfTag(tag);
  if (version === undefined) {
    throw new PlaywrightImageCheckError(
      `${WORKFLOW_PATH}: the image tag "${tag}" is not of the form v<major>.<minor>.<patch>-<variant>`,
    );
  }
  return version;
}

/**
 * @param version - A version string.
 * @returns `true` when it is an exact `major.minor.patch` version (no range, no prefix).
 */
export function isExactVersion(version: string): boolean {
  return EXACT_VERSION.test(version);
}
