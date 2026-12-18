import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LicenseCheckError } from "../errors.js";
import { findBundledPackages } from "./bundled-packages.js";
import { writeTestFile, writeTestPackage } from "./package-tree.test-support.js";

let root = "";

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "openresus-notices-")));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function found(files: readonly string[]): readonly string[] {
  return findBundledPackages(files, root).map(
    (item) => `${item.name} ${item.version} in ${item.inlinedInto ?? "-"}`,
  );
}

describe("findBundledPackages", () => {
  it("SE-07 lists every package once in a fixed order and leaves the project's own code out", () => {
    writeTestPackage(root, { name: "zeta", version: "2.0.0", license: "MIT" });
    writeTestPackage(root, { name: "@scope/alpha", version: "1.2.3", license: "ISC" });
    const files = [
      "apps/server/src/main.ts",
      "node_modules/zeta/index.js",
      "node_modules/zeta/lib/other.js",
      "node_modules/@scope/alpha/index.js",
    ];
    expect(found(files)).toEqual(["@scope/alpha 1.2.3 in -", "zeta 2.0.0 in -"]);
    expect(found([...files].reverse())).toEqual(found(files));
  });

  it("SE-07 reads the innermost package of a nested node_modules path", () => {
    const outer = writeTestPackage(root, { name: "outer" });
    writeTestPackage(outer, { name: "inner", version: "3.0.0" });
    expect(found(["node_modules/outer/node_modules/inner/index.js"])).toEqual(["inner 3.0.0 in -"]);
  });

  it("SE-07 adds the packages that a prebuilt file carries, also the indirect ones", () => {
    writeTestPackage(root, {
      name: "carrier",
      version: "5.0.0",
      dependencies: ["direct"],
      files: {
        "index.min.js.map": JSON.stringify({
          sources: [
            "../node_modules/direct/a.ts",
            "../node_modules/indirect/b.ts",
            "../src/own.ts",
            null,
          ],
        }),
      },
    });
    writeTestPackage(root, { name: "direct", dependencies: ["indirect", "not-installed"] });
    writeTestPackage(root, { name: "indirect", version: "0.1.0", dependencies: ["direct"] });
    expect(found(["node_modules/carrier/index.min.js"])).toEqual([
      "carrier 5.0.0 in -",
      "direct 1.0.0 in carrier 5.0.0",
      "indirect 0.1.0 in carrier 5.0.0",
    ]);
  });

  it("SE-07 fails when a carried package is not among the installed dependencies", () => {
    writeTestPackage(root, {
      name: "carrier",
      files: { "index.js.map": JSON.stringify({ sources: ["../node_modules/lost/a.ts"] }) },
    });
    expect(() => found(["node_modules/carrier/index.js"])).toThrow(LicenseCheckError);
    expect(() => found(["node_modules/carrier/index.js"])).toThrow(
      "carrier 1.0.0 contains code of lost",
    );
  });

  it("SE-07 fails on a package.json without a version", () => {
    writeTestFile(join(root, "node_modules", "broken", "package.json"), '{"name":"broken"}');
    expect(() => found(["node_modules/broken/index.js"])).toThrow(/broken.*version/u);
  });
});
