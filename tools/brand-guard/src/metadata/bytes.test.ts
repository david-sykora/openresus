import { describe, expect, it } from "vitest";

import { MetadataFormatError } from "../errors.js";
import {
  decodeUtf16WithBom,
  hasAscii,
  inflate,
  requireRange,
  splitAtNul,
  uint32,
} from "./bytes.js";
import { bytesOf, deflate, latin1, utf16 } from "./metadata-fixtures.test-support.js";

describe("byte helpers", () => {
  it("accepts ranges inside the data and rejects ranges past either end", () => {
    const bytes = new Uint8Array(4);
    expect(() => {
      requireRange(bytes, 0, 4);
    }).not.toThrow();
    expect(() => {
      requireRange(bytes, 1, 4);
    }).toThrow(MetadataFormatError);
    expect(() => {
      requireRange(bytes, -1, 1);
    }).toThrow(MetadataFormatError);
    expect(() => uint32(bytes, 2)).toThrow(MetadataFormatError);
  });

  it("reads little- and big-endian integers and ASCII prefixes", () => {
    const bytes = Uint8Array.from([1, 0, 0, 0]);
    expect(uint32(bytes, 0, true)).toBe(1);
    expect(uint32(bytes, 0)).toBe(0x01000000);
    expect(hasAscii(latin1("RIFF"), 0, "RIFF")).toBe(true);
    expect(hasAscii(latin1("RIF"), 0, "RIFF")).toBe(false);
  });

  it("splits at the first NUL, or keeps everything as the head", () => {
    const split = splitAtNul(bytesOf(latin1("ab"), [0], latin1("c"), [0]));
    expect([...split.head]).toEqual([...latin1("ab")]);
    expect([...split.rest]).toEqual([...latin1("c"), 0]);
    expect(splitAtNul(latin1("abc")).rest.length).toBe(0);
  });

  it("decodes UTF-16 by its byte order mark", () => {
    expect(decodeUtf16WithBom(bytesOf([0xfe, 0xff], utf16("Gizmo")))).toBe("Gizmo");
    expect(decodeUtf16WithBom(bytesOf([0xff, 0xfe], utf16("Gizmo", true)))).toBe("Gizmo");
    expect(decodeUtf16WithBom(utf16("Gizmo", true))).toBe("Gizmo");
  });

  it("inflates zlib data and reports broken data as a format error", () => {
    expect([...inflate(deflate(latin1("gizmo")))]).toEqual([...latin1("gizmo")]);
    expect(() => inflate(latin1("not zlib"))).toThrow(MetadataFormatError);
  });
});
