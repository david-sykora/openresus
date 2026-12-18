import { describe, expect, it } from "vitest";

import { findBrokenLinks } from "./link-check.js";
import { headingAnchors, maskCode } from "./markdown-text.js";

import type { LinkContext } from "./link-check.js";

const TEXTS: Readonly<Record<string, string>> = {
  "README.md": "# Title\n\n## Part one\n",
  "docs/a.md": "# A\n\n## Details\n",
  "docs/b.md": "# Top\n",
  "docs/devices/x/README.md": "# X\n",
  "docs/pic.png": "",
};

function context(): LinkContext {
  const texts = new Map(Object.entries(TEXTS));
  return {
    files: new Set(texts.keys()),
    anchorsOf: (path: string): ReadonlySet<string> =>
      headingAnchors(maskCode(texts.get(path) ?? "")),
  };
}

function messages(path: string, text: string): readonly string[] {
  return findBrokenLinks(path, text, context()).map(
    (finding) => `${String(finding.line)} ${finding.message}`,
  );
}

describe("findBrokenLinks", () => {
  it("accepts links to files, folders, images, headings and the same file", () => {
    const text = [
      "[a](a.md) [b](../README.md#part-one) [c](devices/x/) [d](devices/x)",
      "![p](pic.png) [e](#top) [f](/docs/a.md#details) [g](a.md#DETAILS)",
      "# Top",
    ].join("\n");
    expect(messages("docs/b.md", text)).toEqual([]);
  });

  it("reports a link to a file that is not in the repository", () => {
    expect(messages("docs/b.md", "x\n[plan](../plans/a.md)")).toEqual([
      "2 the link ../plans/a.md points at a file that is not in the repository",
    ]);
  });

  it("reports a heading that does not exist, in another file and in the same one", () => {
    expect(messages("docs/b.md", "[a](a.md#nope) [b](#missing)")).toEqual([
      "1 the link a.md#nope points at a heading that does not exist in docs/a.md",
      "1 the link #missing points at a heading that does not exist in docs/b.md",
    ]);
  });

  it("reports a link that leaves the repository and one with a broken escape", () => {
    expect(messages("README.md", "[a](../../x.md) [b](a%ZZ.md)")).toHaveLength(2);
  });

  it("reads a percent escape and ignores links in code", () => {
    expect(messages("docs/b.md", "[a](a%2Emd) `[x](gone.md)`\n```\n[y](gone.md)\n```")).toEqual([]);
  });

  it("does not look for a heading in a folder or an image", () => {
    expect(messages("docs/b.md", "[a](devices/x/#frag) [b](pic.png#frag)")).toEqual([]);
  });
});
