import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { MAX_VITEST_WORKERS, verifyChecks } from "./checks.js";
import { MAX_DEFAULT_LINT_THREADS } from "./lint-threads.js";

const VERIFY_CHECKS = verifyChecks(MAX_DEFAULT_LINT_THREADS);

const packageSchema = z.object({ scripts: z.record(z.string(), z.string()) });

function rootScripts(): Readonly<Record<string, string>> {
  const url = new URL("../../../package.json", import.meta.url);
  return packageSchema.parse(JSON.parse(readFileSync(url, "utf8"))).scripts;
}

describe("checks", () => {
  it("lists the 16 checks, each once", () => {
    const commands = VERIFY_CHECKS.map((check) => check.pnpmArguments.join(" ")).sort();
    expect(commands).toEqual(
      [
        "format:check",
        "lint",
        "lint:css",
        "lint:disables",
        "playwright:check",
        "i18n:check",
        "layout:check",
        "data:check",
        "waveforms:check",
        "typecheck",
        "test:coverage",
        "brand-guard files",
        "conformance:check",
        "links:check",
        "deps:check",
        "licenses:check",
      ].sort(),
    );
  });

  it("gives every check a distinct name", () => {
    expect(new Set(VERIFY_CHECKS.map((check) => check.name)).size).toBe(VERIFY_CHECKS.length);
  });

  it("the lint check costs the thread count it is given, and the lint script is the launcher", () => {
    expect(verifyChecks(3).find((check) => check.name === "lint")?.threads).toBe(3);
    expect(verifyChecks(1).find((check) => check.name === "lint")?.threads).toBe(1);
    expect(rootScripts()["lint"]).toBe("tsx tools/verify-runner/src/lint-main.ts");
  });

  it("test:coverage is told how many workers to use, or left to Vitest", () => {
    const argumentsOf = (workers?: number): readonly string[] | undefined =>
      verifyChecks(1, workers).find((check) => check.name === "test:coverage")?.pnpmArguments;
    expect(argumentsOf(16)).toEqual(["test:coverage", "--maxWorkers=16"]);
    expect(argumentsOf(1)).toEqual(["test:coverage", "--maxWorkers=1"]);
    expect(argumentsOf(undefined)).toEqual(["test:coverage"]);
    expect(MAX_VITEST_WORKERS).toBe(16);
  });

  it("every check runs a script that exists in package.json", () => {
    const scripts = rootScripts();
    for (const check of VERIFY_CHECKS) {
      expect(Object.keys(scripts)).toContain(check.pnpmArguments[0]);
    }
  });

  it("the format check keeps its content cache in a file that other Prettier runs do not delete", () => {
    const script = rootScripts()["format:check"] ?? "";
    expect(script).toContain("--cache --cache-strategy content");
    expect(script).toContain("--cache-location node_modules/.cache/prettier/format-check.cache");
  });
});
