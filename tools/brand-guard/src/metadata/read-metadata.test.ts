import { describe, expect, it } from "vitest";

import {
  bytesOf,
  fontFile,
  id3Tag,
  latin1,
  nameTable,
  pngFile,
  utf16,
  utf8,
  webpFile,
} from "./metadata-fixtures.test-support.js";
import { readBinaryMetadata, readSvgMetadata } from "./read-metadata.js";

function pngWithAuthor(author: string): Uint8Array {
  return pngFile([{ type: "tEXt", data: bytesOf(latin1("Author"), [0], latin1(author)) }]);
}

describe("readBinaryMetadata", () => {
  it("dispatches PNG, WebP, MP3 and fonts by their content", () => {
    expect(readBinaryMetadata(pngWithAuthor("Gizmo"))).toEqual({
      kind: "text",
      text: "tEXt Author: Gizmo",
    });
    expect(readBinaryMetadata(webpFile([{ type: "XMP ", data: utf8("gizmo") }]))).toEqual({
      kind: "text",
      text: "XMP: gizmo",
    });
    expect(
      readBinaryMetadata(id3Tag([{ id: "TIT2", data: bytesOf([0], latin1("Gizmo")) }])),
    ).toEqual({
      kind: "text",
      text: "TIT2: Gizmo",
    });
    const font = fontFile([
      { type: "name", data: nameTable([{ platform: 3, nameId: 4, text: utf16("Gizmo") }]) },
    ]);
    expect(readBinaryMetadata(font)).toEqual({ kind: "text", text: "name 4: Gizmo" });
  });

  it("reports an unsupported binary format as unreadable", () => {
    const result = readBinaryMetadata(bytesOf(latin1("GIF89a"), [0, 0]));
    expect(result.kind).toBe("unreadable");
    expect(result.kind === "unreadable" ? result.reason : "").toContain(
      "unsupported binary format",
    );
  });

  it("reports a broken file of a known format as unreadable", () => {
    expect(readBinaryMetadata(pngFile([], false))).toEqual({
      kind: "unreadable",
      reason: "broken PNG file: PNG without IEND chunk",
    });
  });
});

describe("readSvgMetadata", () => {
  it("joins the text elements and the metadata of embedded images", () => {
    const image = Buffer.from(pngWithAuthor("Gizmo")).toString("base64");
    const svg = `<svg><title>Front</title><image href="data:image/png;base64,${image}"/></svg>`;
    expect(readSvgMetadata(svg)).toEqual({
      kind: "text",
      text: "title: Front\ntEXt Author: Gizmo",
    });
  });

  it("reports an embedded image that cannot be read", () => {
    const image = Buffer.from("GIF89a\0\0").toString("base64");
    const result = readSvgMetadata(`<image href="data:image/gif;base64,${image}"/>`);
    expect(result.kind === "unreadable" ? result.reason : "").toMatch(
      /^embedded image: unsupported/,
    );
  });
});
