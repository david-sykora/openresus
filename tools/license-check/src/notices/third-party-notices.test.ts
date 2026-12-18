import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LICENCE_FALLBACKS } from "./licence-fallbacks.js";
import { writeTestPackage } from "./package-tree.test-support.js";
import { formatServerNotices } from "./third-party-notices.js";

import type { BundledPackage } from "./bundled-packages.js";
import type { LicenceFallback } from "./licence-fallbacks.js";

const FALLBACK: LicenceFallback = {
  name: "bare",
  version: "1.0.0",
  licence: "MIT",
  reason: "test",
  text: "FALLBACK TEXT",
};

let root = "";

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "openresus-notices-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Writes a package with these files and describes it as bundled. */
function bundled(
  name: string,
  files: Readonly<Record<string, string>>,
  inlinedInto?: string,
): BundledPackage {
  const directory = writeTestPackage(root, { name, license: "MIT", files });
  return { name, version: "1.0.0", licence: "MIT", directory, inlinedInto };
}

describe("formatServerNotices", () => {
  it.each(["LICENSE", "license", "LICENCE.md", "License-MIT.txt", "COPYING"])(
    "SE-07 takes the text of a file named %s",
    (fileName) => {
      const text = formatServerNotices([bundled("one", { [fileName]: "THE TEXT\r\nline\n" })], []);
      expect(text).toContain("one 1.0.0\nLicence: MIT\n\nTHE TEXT\nline\n");
      expect(text).not.toContain("\r");
    },
  );

  it("SE-07 joins several licence files and the NOTICE file in a fixed order", () => {
    const text = formatServerNotices(
      [bundled("one", { NOTICE: "N", "LICENSE-MIT": "M", "LICENSE-APACHE": "A" })],
      [],
    );
    expect(text).toContain("\n\nA\n\nM\n\nN\n");
  });

  it("SE-07 names the package that carries an inlined one", () => {
    const text = formatServerNotices([bundled("one", { LICENSE: "T" }, "two 2.0.0")], []);
    expect(text).toContain("one 1.0.0 (included in two 2.0.0)");
  });

  it.each([
    ["no licence file", {}],
    ["an empty licence file", { LICENSE: " \n" }],
    ["only a source file with such a name", { "license.js": "code", "notice.d.ts": "code" }],
  ])("SE-07 fails for a package with %s and no fallback", (_case, files) => {
    expect(() => formatServerNotices([bundled("bare", files)], [])).toThrow("bare 1.0.0 (MIT)");
  });

  it("SE-07 uses an approved fallback for exactly the version and licence it names", () => {
    const item = bundled("bare", {});
    expect(formatServerNotices([item], [FALLBACK])).toContain("FALLBACK TEXT");
    for (const changed of [{ version: "1.0.1" }, { licence: "ISC" }]) {
      expect(() => formatServerNotices([{ ...item, ...changed }], [FALLBACK])).toThrow(
        "without a licence file",
      );
    }
  });

  it("SE-07 fails on a fallback that no package needs", () => {
    const item = bundled("bare", { LICENSE: "OWN" });
    expect(() => formatServerNotices([item], [FALLBACK])).toThrow(
      "licence fallbacks that no bundled package needs: bare 1.0.0",
    );
  });

  it("SE-07 every approved fallback has a reason and a copyright line", () => {
    for (const fallback of LICENCE_FALLBACKS) {
      expect(fallback.reason, fallback.name).not.toBe("");
      expect(fallback.text, fallback.name).toMatch(/^Copyright \(c\) \S/mu);
    }
  });
});
