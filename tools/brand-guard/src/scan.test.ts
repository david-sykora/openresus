import { describe, expect, it } from "vitest";

import { createTermMatcher } from "./matcher.js";
import { bytesOf, latin1, pngFile } from "./metadata/metadata-fixtures.test-support.js";
import { isBinary, scanCommitMessage, scanFiles } from "./scan.js";

import type { FileAccess } from "./scan.js";

const encoder = new TextEncoder();

function fakeAccess(files: ReadonlyMap<string, Uint8Array>): FileAccess {
  return {
    readFile: (path: string): Uint8Array => files.get(path) ?? new Uint8Array(),
  };
}

describe("isBinary", () => {
  it("detects NUL bytes as binary", () => {
    expect(isBinary(new Uint8Array([65, 0, 66]))).toBe(true);
  });

  it("treats text as non-binary", () => {
    expect(isBinary(encoder.encode("plain text"))).toBe(false);
    expect(isBinary(new Uint8Array())).toBe(false);
  });
});

describe("scanFiles", () => {
  const matcher = createTermMatcher(["acme"]);

  it("reports matches in paths and text content", () => {
    const access = fakeAccess(
      new Map([
        ["docs/acme.md", encoder.encode("clean")],
        ["src/a.ts", encoder.encode("x\nACME")],
      ]),
    );
    expect(scanFiles(["docs/acme.md", "src/a.ts"], matcher, access)).toEqual({
      violations: [
        { source: "docs/acme.md", location: "path", line: 1, term: "acme" },
        { source: "src/a.ts", location: "content", line: 2, term: "acme" },
      ],
      unreadable: [],
    });
  });

  it("checks the metadata of binary files instead of their content", () => {
    const png = pngFile([
      { type: "tEXt", data: bytesOf(latin1("Title"), [0], latin1("clean")) },
      { type: "tEXt", data: bytesOf(latin1("Author"), [0], latin1("acme device")) },
      { type: "IDAT", data: latin1("acme pixels") },
    ]);
    expect(scanFiles(["img.png"], matcher, fakeAccess(new Map([["img.png", png]])))).toEqual({
      violations: [{ source: "img.png", location: "metadata", line: 2, term: "acme" }],
      unreadable: [],
    });
  });

  it("reports a binary file whose metadata cannot be read instead of skipping it", () => {
    const access = fakeAccess(new Map([["data.bin", bytesOf(latin1("GIF89a"), [0])]]));
    const report = scanFiles(["data.bin"], matcher, access);
    expect(report.violations).toEqual([]);
    expect(report.unreadable).toHaveLength(1);
    expect(report.unreadable[0]?.source).toBe("data.bin");
  });

  it("also checks the decoded metadata of SVG files", () => {
    const svg = encoder.encode("<svg>\n<title>&#97;cme front</title>\n</svg>");
    const access = fakeAccess(new Map([["art/front.SVG", svg]]));
    expect(scanFiles(["art/front.SVG"], matcher, access)).toEqual({
      violations: [{ source: "art/front.SVG", location: "metadata", line: 1, term: "acme" }],
      unreadable: [],
    });
  });

  it("reports an SVG with an unreadable embedded image", () => {
    const image = Buffer.from("GIF89a\0").toString("base64");
    const svg = encoder.encode(`<svg><image href="data:image/gif;base64,${image}"/></svg>`);
    const report = scanFiles(["a.svg"], matcher, fakeAccess(new Map([["a.svg", svg]])));
    expect(report.unreadable.map((file) => file.source)).toEqual(["a.svg"]);
  });
});

describe("scanCommitMessage", () => {
  it("reports matches in the commit message", () => {
    expect(scanCommitMessage("feat: add\n\nacme support", createTermMatcher(["acme"]))).toEqual([
      { source: "commit message", location: "commitMessage", line: 3, term: "acme" },
    ]);
  });
});
