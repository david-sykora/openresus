import { describe, expect, it } from "vitest";

import { PlaywrightImageCheckError } from "./errors.js";
import { workflowWithImage } from "./fixtures.test-support.js";
import { isExactVersion, readImageVersion } from "./image-tag.js";

describe("readImageVersion", () => {
  it("reads the version from the tag of the image line", () => {
    const workflow = workflowWithImage("mcr.microsoft.com/playwright:v1.64.0-noble");
    expect(readImageVersion(workflow)).toBe("1.64.0");
  });

  it("accepts a tag without a variant, quotes and a trailing comment", () => {
    expect(readImageVersion(workflowWithImage("mcr.microsoft.com/playwright:v2.0.11"))).toBe(
      "2.0.11",
    );
    expect(
      readImageVersion(workflowWithImage('"mcr.microsoft.com/playwright:v1.64.0-noble" # pinned')),
    ).toBe("1.64.0");
  });

  it("fails with a clear message when there is no image line", () => {
    expect(() => readImageVersion("jobs:\n  verify:\n    runs-on: ubuntu-latest\n")).toThrow(
      /no "image: mcr\.microsoft\.com\/playwright:v<version>-<variant>" line found/,
    );
    expect(() => readImageVersion("")).toThrow(PlaywrightImageCheckError);
  });

  it("ignores images of other repositories and commented lines", () => {
    const workflow = [
      "      image: node:24",
      "      # image: mcr.microsoft.com/playwright:v1.0.0-noble",
      "",
    ].join("\n");
    expect(() => readImageVersion(workflow)).toThrow(/no "image: /);
  });

  it("fails when there is more than one Playwright image line", () => {
    const workflow = [
      workflowWithImage("mcr.microsoft.com/playwright:v1.64.0-noble"),
      workflowWithImage("mcr.microsoft.com/playwright:v1.63.0-noble"),
    ].join("\n");
    expect(() => readImageVersion(workflow)).toThrow(/2 Playwright image lines found/);
  });

  it("fails when the tag has no exact version", () => {
    for (const tag of ["latest", "v1.64-noble", "1.64.0-noble", "v1.64.0 noble", "noble"]) {
      const workflow = workflowWithImage(`mcr.microsoft.com/playwright:${tag}`);
      expect(() => readImageVersion(workflow), tag).toThrow(PlaywrightImageCheckError);
    }
    expect(() =>
      readImageVersion(workflowWithImage("mcr.microsoft.com/playwright:latest")),
    ).toThrow(/the image tag "latest" is not of the form/);
  });
});

describe("isExactVersion", () => {
  it("accepts only major.minor.patch", () => {
    expect(isExactVersion("1.64.0")).toBe(true);
    for (const version of [
      "^1.64.0",
      "~1.64.0",
      "1.64",
      "1.64.0-beta.1",
      ">=1.0.0",
      "v1.64.0",
      "",
    ]) {
      expect(isExactVersion(version), version).toBe(false);
    }
  });
});
