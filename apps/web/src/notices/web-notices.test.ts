import { describe, expect, it } from "vitest";

import { WebNoticeError, formatWebNotices, parseBundledPackages } from "./web-notices.js";

const PACKAGE = { name: "one", version: "1.0.0", identifier: "MIT", text: "MIT TEXT\r\nline\n" };

describe("web notices", () => {
  it("SE-07 writes name, version, licence and text of every package and font", () => {
    const text = formatWebNotices([PACKAGE], [{ fonts: ["B.ttf", "A.ttf"], text: "OFL TEXT\n" }]);
    expect(text).toContain("one 1.0.0\nLicence: MIT\n\nMIT TEXT\nline\n");
    expect(text).toContain("Fonts: A.ttf, B.ttf\nLicence: OFL-1.1\n\nOFL TEXT\n");
    expect(text).toContain("LICENSE.txt");
  });

  it("SE-07 names the sources, the licence and the changes of the bundled data", () => {
    const text = formatWebNotices([PACKAGE], []);
    expect(text).toContain("the packages, fonts and data below");
    expect(text).toContain("PTB-XL, a large publicly available");
    expect(text).toContain("(version 1.0.3). PhysioNet 2022, https://doi.org/10.13026/kfzx-aw45");
    expect(text).toContain("PTB-XL+, a comprehensive electrocardiographic feature dataset");
    expect(text).toContain("https://doi.org/10.13026/g6h6-7g88");
    expect(text).toContain("Licence: CC-BY-4.0, https://creativecommons.org/licenses/by/4.0/");
    expect(text).toContain("\nChanges: ");
  });

  it.each([
    ["no text", { name: "bare", version: "2.0.0", identifier: "MIT" }],
    ["an empty text", { name: "bare", version: "2.0.0", identifier: "MIT", text: " \n" }],
    [
      "a licence that asks for the NOTICE file",
      { name: "bare", version: "2.0.0", identifier: "Apache-2.0", text: "T" },
    ],
  ])("SE-07 stops the build for a package with %s", (_case, item) => {
    expect(() => formatWebNotices([PACKAGE, item], [])).toThrow(WebNoticeError);
    expect(() => formatWebNotices([PACKAGE, item], [])).toThrow("bare 2.0.0");
  });

  it("SE-07 names a package without a licence field", () => {
    const item = { name: "bare", version: "2.0.0" };
    expect(() => formatWebNotices([item], [])).toThrow("bare 2.0.0 (no licence)");
    expect(formatWebNotices([{ ...item, text: "T" }], [])).toContain("Licence: see the text");
  });

  it("SE-07 refuses a package list of another shape", () => {
    expect(parseBundledPackages(JSON.stringify([PACKAGE]))).toEqual([PACKAGE]);
    expect(() => parseBundledPackages('[{"name":"one"}]')).toThrow(WebNoticeError);
  });
});
