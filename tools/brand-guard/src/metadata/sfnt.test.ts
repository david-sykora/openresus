import { describe, expect, it } from "vitest";

import { MetadataFormatError } from "../errors.js";
import {
  bytesOf,
  fontFile,
  latin1,
  nameTable,
  u32,
  utf16,
} from "./metadata-fixtures.test-support.js";
import { isFont, readFontMetadata } from "./sfnt.js";

const NAMES = nameTable([
  { platform: 3, nameId: 1, text: utf16("Gizmo Sans") },
  { platform: 1, nameId: 7, text: latin1("Gizmo is a mark") },
  { platform: 3, nameId: 1, text: utf16("Gizmo Sans") },
]);

describe("isFont", () => {
  it("recognises TrueType, OpenType and collection headers", () => {
    expect(isFont(fontFile([]))).toBe(true);
    expect(isFont(latin1("OTTO...."))).toBe(true);
    expect(isFont(latin1("ttcf...."))).toBe(true);
    expect(isFont(latin1("wOF2...."))).toBe(false);
    expect(isFont(latin1("OT"))).toBe(false);
  });
});

describe("readFontMetadata", () => {
  it("reads every name record once, UTF-16BE and Macintosh 8-bit", () => {
    const font = fontFile([
      { type: "head", data: new Uint8Array(4) },
      { type: "name", data: NAMES },
    ]);
    expect(readFontMetadata(font)).toEqual(["name 1: Gizmo Sans", "name 7: Gizmo is a mark"]);
  });

  it("returns nothing for a font without a name table", () => {
    expect(readFontMetadata(fontFile([{ type: "head", data: new Uint8Array(4) }]))).toEqual([]);
  });

  it("reads the fonts of a collection", () => {
    const font = fontFile([{ type: "name", data: NAMES }], 16);
    const collection = bytesOf(latin1("ttcf"), u32(0x00010000), u32(1), u32(16), font);
    expect(readFontMetadata(collection)).toEqual(["name 1: Gizmo Sans", "name 7: Gizmo is a mark"]);
  });

  it("fails on a name table or a collection that runs past the end", () => {
    const font = fontFile([{ type: "name", data: NAMES }]);
    expect(() => readFontMetadata(font.subarray(0, font.length - 3))).toThrow(MetadataFormatError);
    const collection = bytesOf(latin1("ttcf"), u32(0x00010000), u32(1000));
    expect(() => readFontMetadata(collection)).toThrow(MetadataFormatError);
  });
});
