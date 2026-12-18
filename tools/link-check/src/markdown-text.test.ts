import { describe, expect, it } from "vitest";

import { extractLinks, headingAnchors, maskCode, slugOf } from "./markdown-text.js";

describe("maskCode", () => {
  it("blanks fenced blocks and inline code and keeps every line and column", () => {
    const text = "a `[x](y.md)` b\n```md\n[z](w.md)\n```\n[v](u.md)";
    const masked = maskCode(text);
    expect(masked.split("\n")).toHaveLength(5);
    expect(masked.length).toBe(text.length);
    expect(masked).not.toContain("y.md");
    expect(masked).not.toContain("w.md");
    expect(masked).toContain("[v](u.md)");
  });

  it("closes a fence only with the same character and at least the same length", () => {
    const masked = maskCode("````\n```\n[a](b.md)\n````\n[c](d.md)");
    expect(masked).not.toContain("b.md");
    expect(masked).toContain("d.md");
  });
});

describe("extractLinks", () => {
  it("finds inline links, images and link definitions with their line", () => {
    const text = '[a](one.md) and ![i](pic.png "title")\n\n[ref]: two.md\n[b](<three four.md>)';
    expect(extractLinks(text)).toEqual([
      { line: 1, target: "one.md" },
      { line: 1, target: "pic.png" },
      { line: 3, target: "two.md" },
      { line: 4, target: "three four.md" },
    ]);
  });

  it("leaves out addresses with a scheme and an empty target", () => {
    expect(
      extractLinks("[a](https://x.example) [b](mailto:a@b.example) [c]() [d](//cdn.example/x)"),
    ).toEqual([]);
  });

  it("keeps an anchor inside the same file", () => {
    expect(extractLinks("[a](#heading)")).toEqual([{ line: 1, target: "#heading" }]);
  });
});

describe("headingAnchors", () => {
  it("gives a heading the anchor GitHub gives it", () => {
    expect(slugOf("Verify gate (`pnpm gate`)")).toBe("verify-gate-pnpm-gate");
    expect(slugOf("The [model](x.md) & Q&A: why?")).toBe("the-model--qa-why");
    expect(slugOf("Šablona úkolu")).toBe("šablona-úkolu");
  });

  it("numbers a repeated heading and ignores headings in code", () => {
    const masked = maskCode("# Plan\n## Plan\n## Plan\n```\n# Hidden\n```\n#NotAHeading");
    expect([...headingAnchors(masked)]).toEqual(["plan", "plan-1", "plan-2"]);
  });
});
