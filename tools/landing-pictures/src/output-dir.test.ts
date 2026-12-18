import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { LandingPicturesError } from "./landing-pictures-error.js";
import { OUTPUT_VARIABLE, resolveOutputDir } from "./output-dir.js";

describe("resolveOutputDir", () => {
  it("uses the committed folder when the variable is not set", () => {
    expect(resolveOutputDir(undefined, "/repo/pictures")).toBe("/repo/pictures");
  });

  it("uses the folder of the variable, for the second run", () => {
    expect(resolveOutputDir("/tmp/second", "/repo/pictures")).toBe("/tmp/second");
  });

  it("resolves a relative folder against the working directory", () => {
    expect(resolveOutputDir("second", "/repo/pictures")).toBe(resolve("second"));
  });

  it("refuses an empty value and names the variable", () => {
    expect(() => resolveOutputDir("", "/repo/pictures")).toThrow(LandingPicturesError);
    expect(() => resolveOutputDir("", "/repo/pictures")).toThrow(OUTPUT_VARIABLE);
  });
});
