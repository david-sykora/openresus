import { describe, expect, it } from "vitest";

import { checkPlaywrightVersions } from "./check.js";
import { PlaywrightImageCheckError } from "./errors.js";
import {
  MATCHING_PACKAGE,
  MATCHING_WORKFLOW,
  packageWithPlaywright,
  workflowWithImage,
} from "./fixtures.test-support.js";

describe("checkPlaywrightVersions", () => {
  it("returns the version when the image tag and the pin match", () => {
    expect(checkPlaywrightVersions(MATCHING_WORKFLOW, MATCHING_PACKAGE)).toBe("1.64.0");
  });

  it("fails with both versions and both files named when they differ", () => {
    const workflow = workflowWithImage("mcr.microsoft.com/playwright:v1.63.2-noble");
    expect(() => checkPlaywrightVersions(workflow, MATCHING_PACKAGE)).toThrow(
      "the Playwright image in .github/workflows/ci.yml is v1.63.2 but package.json pins @playwright/test 1.64.0; change the image tag and the pin in the same commit",
    );
  });

  it("fails when the package is ahead of the image", () => {
    expect(() =>
      checkPlaywrightVersions(MATCHING_WORKFLOW, packageWithPlaywright("1.65.0")),
    ).toThrow(PlaywrightImageCheckError);
  });

  it("fails when the image line is missing", () => {
    expect(() => checkPlaywrightVersions("jobs: {}\n", MATCHING_PACKAGE)).toThrow(
      /line found|no "image:/,
    );
  });
});
