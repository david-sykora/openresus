import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { KEY_USAGE_PLAN } from "./key-usage-plan.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

/** The first repository path a reason names: the file that builds the keys of the prefix. */
function builderOf(reason: string): string {
  return /(?:apps|devices|packages)\/[\w./-]+\.tsx?/u.exec(reason)?.[0] ?? "";
}

describe("KEY_USAGE_PLAN", () => {
  it("names the file of the plan and the source folders of the apps, devices and packages", () => {
    expect(KEY_USAGE_PLAN.planFile).toBe("tools/i18n-codegen/src/key-usage-plan.ts");
    expect(readFileSync(join(repositoryRoot, KEY_USAGE_PLAN.planFile), "utf8")).toContain(
      "KEY_USAGE_PLAN",
    );
    expect(KEY_USAGE_PLAN.sourceDirectories).toEqual(["apps", "devices", "packages"]);
  });

  it("lists every prefix once", () => {
    const prefixes = KEY_USAGE_PLAN.dynamicPrefixes.map((entry) => entry.prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });

  it.each(KEY_USAGE_PLAN.dynamicPrefixes.map((entry) => [entry.prefix, entry.reason] as const))(
    "keeps %s because the file its reason names builds it",
    (prefix, reason) => {
      const builder = builderOf(reason);
      expect(builder, reason).not.toBe("");
      expect(readFileSync(join(repositoryRoot, builder), "utf8")).toContain(prefix);
    },
  );
});
