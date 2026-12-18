import { describe, expect, it } from "vitest";

import { bytesOf, latin1, pngFile } from "./metadata-fixtures.test-support.js";
import { decodeCharacterReferences, svgEmbeddedImages, svgTextElements } from "./svg.js";

describe("decodeCharacterReferences", () => {
  it("decodes decimal, hexadecimal and named references and keeps invalid ones", () => {
    expect(decodeCharacterReferences("&#71;&#x69;zmo &lt;&amp;&gt; &quot;&apos;")).toBe(
      "Gizmo <&> \"'",
    );
    expect(decodeCharacterReferences("&#x110000; &#9999999;")).toBe("&#x110000; &#9999999;");
  });
});

describe("svgTextElements", () => {
  it("returns the decoded title, desc and metadata elements", () => {
    const svg = [
      "<svg><title id='t'>&#71;izmo front</title>",
      "<desc>Drawn for <b>gizmo</b></desc><g><text>skip</text></g>",
      "<metadata><dc:creator>Gizmo</dc:creator></metadata></svg>",
    ].join("\n");
    expect(svgTextElements(svg)).toEqual([
      "title: Gizmo front",
      "desc: Drawn for <b>gizmo</b>",
      "metadata: <dc:creator>Gizmo</dc:creator>",
    ]);
  });
});

describe("svgEmbeddedImages", () => {
  it("decodes base64 data URLs, ignoring line breaks", () => {
    const png = pngFile([{ type: "tEXt", data: bytesOf(latin1("Author"), [0], latin1("Gizmo")) }]);
    const base64 = Buffer.from(png).toString("base64");
    const svg = `<image href="data:image/png;base64,${base64.slice(0, 10)}\n${base64.slice(10)}"/>`;
    expect(svgEmbeddedImages(svg)).toEqual([png]);
    expect(svgEmbeddedImages("<image href='other.png'/>")).toEqual([]);
  });
});
