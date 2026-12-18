import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { checkLinks } from "./check.js";
import { formatProblem } from "./problem.js";
import { createCheckSystem } from "./system.js";

const PackageVersion = z.looseObject({ version: z.string() });

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

/** Tests that start git can be slow on a loaded machine (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("link-check on this repository", { timeout: PROCESS_TIMEOUT_MS }, () => {
  it("finds no broken link", () => {
    const result = checkLinks(createCheckSystem(REPOSITORY_ROOT));
    expect(result.problems.map(formatProblem)).toEqual([]);
    expect(result.fileCount).toBeGreaterThan(1000);
  });

  it("every package.json has the version of the root package.json", () => {
    const system = createCheckSystem(REPOSITORY_ROOT);
    const versionOf = (path: string): string =>
      PackageVersion.parse(JSON.parse(system.readTextFile(path) ?? "{}")).version;
    const manifests = system
      .listFiles()
      .filter((path) => path === "package.json" || path.endsWith("/package.json"));
    expect(manifests.length).toBeGreaterThan(20);
    const rootVersion = versionOf("package.json");
    expect(rootVersion).toMatch(/^\d+\.\d+\.\d+$/u);
    expect(manifests.filter((path) => versionOf(path) !== rootVersion)).toEqual([]);
  });
});
