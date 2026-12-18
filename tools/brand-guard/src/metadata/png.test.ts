import { describe, expect, it } from "vitest";

import { MetadataFormatError } from "../errors.js";
import {
  bytesOf,
  deflate,
  latin1,
  pngFile,
  utf16,
  utf8,
} from "./metadata-fixtures.test-support.js";
import { isPng, readPngMetadata } from "./png.js";

describe("isPng", () => {
  it("recognises the PNG signature only", () => {
    expect(isPng(pngFile([]))).toBe(true);
    expect(isPng(latin1("GIF89a and more"))).toBe(false);
    expect(isPng(new Uint8Array([0x89]))).toBe(false);
  });
});

describe("readPngMetadata", () => {
  it("reads the keyword and text of tEXt chunks", () => {
    const file = pngFile([
      { type: "tEXt", data: bytesOf(latin1("Author"), [0], latin1("Gizmo Works")) },
    ]);
    expect(readPngMetadata(file)).toEqual(["tEXt Author: Gizmo Works"]);
  });

  it("reads a tEXt chunk without a separator as a keyword", () => {
    const file = pngFile([{ type: "tEXt", data: latin1("Gizmo") }]);
    expect(readPngMetadata(file)).toEqual(["tEXt Gizmo: "]);
  });

  it("inflates zTXt chunks", () => {
    const data = bytesOf(latin1("Comment"), [0, 0], deflate(latin1("made by gizmo")));
    expect(readPngMetadata(pngFile([{ type: "zTXt", data }]))).toEqual([
      "zTXt Comment: made by gizmo",
    ]);
  });

  it("reads plain and compressed iTXt chunks with language and translated keyword", () => {
    const plain = bytesOf(
      latin1("Title"),
      [0, 0, 0],
      latin1("en"),
      [0],
      utf8("Titel"),
      [0],
      utf8("Gizmo ü"),
    );
    const packed = bytesOf(latin1("Note"), [0, 1, 0], [0], [0], deflate(utf8("packed gizmo")));
    expect(
      readPngMetadata(
        pngFile([
          { type: "iTXt", data: plain },
          { type: "iTXt", data: packed },
        ]),
      ),
    ).toEqual(["iTXt Title en Titel: Gizmo ü", "iTXt Note  : packed gizmo"]);
  });

  it("reads the printable runs of eXIf and of the inflated iCCP profile", () => {
    const exif = bytesOf(
      latin1("MM"),
      [0, 42, 0, 0, 0, 8],
      latin1("Gizmo Camera"),
      [0],
      utf16("Wide", true),
    );
    const icc = bytesOf(
      latin1("profile"),
      [0, 0],
      deflate(bytesOf([0, 0, 1], latin1("desc Gizmo RGB"), [0, 7])),
    );
    expect(
      readPngMetadata(
        pngFile([
          { type: "eXIf", data: exif },
          { type: "iCCP", data: icc },
        ]),
      ),
    ).toEqual(
      // Overlapping runs (an 8-bit tail read as UTF-16) are harmless extra text for the scan.
      expect.arrayContaining([
        "eXIf: Gizmo Camera",
        "eXIf: Wide",
        "iCCP profile",
        "iCCP: desc Gizmo RGB",
      ]),
    );
  });

  it("ignores image chunks", () => {
    expect(readPngMetadata(pngFile([{ type: "IDAT", data: latin1("Gizmo") }]))).toEqual([]);
  });

  it("fails on a file without IEND, a truncated chunk or broken compressed text", () => {
    expect(() => readPngMetadata(pngFile([], false))).toThrow(MetadataFormatError);
    const truncated = pngFile([{ type: "tEXt", data: latin1("Title") }]).subarray(0, 14);
    expect(() => readPngMetadata(truncated)).toThrow(MetadataFormatError);
    const broken = bytesOf(latin1("Comment"), [0, 0], latin1("not zlib"));
    expect(() => readPngMetadata(pngFile([{ type: "zTXt", data: broken }]))).toThrow(
      MetadataFormatError,
    );
  });
});
