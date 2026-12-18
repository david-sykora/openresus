import { describe, expect, it } from "vitest";

import { checkPackages } from "./check.js";

import type { LicenceException } from "./exceptions.js";
import type { InstalledPackage } from "./inventory.js";

const ALLOWED: ReadonlySet<string> = new Set(["mit", "isc", "apache-2.0"]);

function pkg(name: string, license: string, version = "1.0.0"): InstalledPackage {
  return { name, version, license, path: `node_modules/.pnpm/${name}@${version}/${name}` };
}

function exception(name: string, license: string, versionRange = "^1.0.0"): LicenceException {
  return { name, versionRange, license, reason: "checked by hand" };
}

describe("checkPackages", () => {
  it("passes packages with an allowed licence", () => {
    const result = checkPackages([pkg("a", "MIT"), pkg("b", "(MIT OR GPL-2.0-only)")], ALLOWED, []);
    expect(result).toEqual({ violations: [], unusedExceptions: [] });
  });

  it("reports a disallowed licence with name, version, licence and path", () => {
    const result = checkPackages([pkg("a", "GPL-2.0-only", "3.1.4")], ALLOWED, []);
    expect(result.violations).toEqual([
      {
        name: "a",
        version: "3.1.4",
        license: "GPL-2.0-only",
        path: "node_modules/.pnpm/a@3.1.4/a",
        reason: "licence is not on the allow list",
      },
    ]);
  });

  it.each(["Unknown", "unknown", ""])("reports the missing licence %j", (license) => {
    const result = checkPackages([pkg("a", license)], ALLOWED, []);
    expect(result.violations.map((violation) => violation.reason)).toEqual([
      "no licence information",
    ]);
  });

  it("reports a licence that is not a valid SPDX expression", () => {
    const result = checkPackages([pkg("a", "SEE LICENSE IN LICENSE.txt")], ALLOWED, []);
    expect(result.violations.map((violation) => violation.reason)).toEqual([
      "licence is not a valid SPDX expression",
    ]);
  });

  it("requires every operand of AND", () => {
    const result = checkPackages([pkg("a", "MIT AND GPL-2.0-only")], ALLOWED, []);
    expect(result.violations).toHaveLength(1);
  });

  it("accepts a package covered by an exception and marks it used", () => {
    const covering = exception("a", "GPL-2.0-only");
    const result = checkPackages([pkg("a", "GPL-2.0-only")], ALLOWED, [covering]);
    expect(result).toEqual({ violations: [], unusedExceptions: [] });
  });

  it("lets an exception cover an unknown licence", () => {
    const result = checkPackages([pkg("a", "Unknown")], ALLOWED, [exception("a", "Unknown")]);
    expect(result).toEqual({ violations: [], unusedExceptions: [] });
  });

  it("fails an exception that covers no package", () => {
    const stale = exception("gone", "GPL-2.0-only");
    const result = checkPackages([pkg("a", "MIT")], ALLOWED, [stale]);
    expect(result.unusedExceptions).toEqual([stale]);
  });

  it("fails an exception for a package that is allowed anyway", () => {
    const needless = exception("a", "MIT");
    const result = checkPackages([pkg("a", "MIT")], ALLOWED, [needless]);
    expect(result.unusedExceptions).toEqual([needless]);
  });

  it("does not cover a version outside the range", () => {
    const narrow = exception("a", "GPL-2.0-only", "^1.0.0");
    const result = checkPackages([pkg("a", "GPL-2.0-only", "2.0.0")], ALLOWED, [narrow]);
    expect(result.violations).toHaveLength(1);
    expect(result.unusedExceptions).toEqual([narrow]);
  });

  it("does not cover a changed licence", () => {
    const old = exception("a", "GPL-2.0-only");
    const result = checkPackages([pkg("a", "AGPL-3.0-only")], ALLOWED, [old]);
    expect(result.violations).toHaveLength(1);
    expect(result.unusedExceptions).toEqual([old]);
  });

  it("covers several versions with one exception", () => {
    const covering = exception("a", "GPL-2.0-only", ">=1.0.0 <3.0.0");
    const packages = [pkg("a", "GPL-2.0-only", "1.5.0"), pkg("a", "GPL-2.0-only", "2.5.0")];
    expect(checkPackages(packages, ALLOWED, [covering])).toEqual({
      violations: [],
      unusedExceptions: [],
    });
  });

  it("passes an empty tree", () => {
    expect(checkPackages([], ALLOWED, [])).toEqual({ violations: [], unusedExceptions: [] });
  });
});
