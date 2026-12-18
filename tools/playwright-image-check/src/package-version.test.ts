import { describe, expect, it } from "vitest";

import { packageWithPlaywright } from "./fixtures.test-support.js";
import { readPlaywrightVersion } from "./package-version.js";

describe("readPlaywrightVersion", () => {
  it("reads the exact version from devDependencies", () => {
    expect(readPlaywrightVersion(packageWithPlaywright("1.64.0"))).toBe("1.64.0");
  });

  it("reads the exact version from dependencies", () => {
    const text = JSON.stringify({ dependencies: { "@playwright/test": "1.2.3" } });
    expect(readPlaywrightVersion(text)).toBe("1.2.3");
  });

  it("fails when the version is a range", () => {
    expect(() => readPlaywrightVersion(packageWithPlaywright("^1.64.0"))).toThrow(
      /must be pinned to an exact version, found "\^1\.64\.0"/,
    );
  });

  it("fails when @playwright/test is not declared", () => {
    expect(() => readPlaywrightVersion(JSON.stringify({ devDependencies: {} }))).toThrow(
      /@playwright\/test is not declared/,
    );
    expect(() => readPlaywrightVersion("{}")).toThrow(/is not declared/);
  });

  it("fails when the file is not JSON or has an unexpected shape", () => {
    expect(() => readPlaywrightVersion("{ nope")).toThrow(/package\.json: not valid JSON/);
    expect(() => readPlaywrightVersion(JSON.stringify({ devDependencies: [] }))).toThrow(
      /unexpected shape/,
    );
    expect(() =>
      readPlaywrightVersion(JSON.stringify({ devDependencies: { "@playwright/test": 1 } })),
    ).toThrow(/unexpected shape/);
  });
});
