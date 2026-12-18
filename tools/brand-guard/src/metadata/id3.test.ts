import { describe, expect, it } from "vitest";

import { MetadataFormatError } from "../errors.js";
import { isMp3, readMp3Metadata } from "./id3.js";
import {
  bytesOf,
  id3Tag,
  id3v1Trailer,
  id3v22Tag,
  latin1,
  syncsafe,
  utf16,
  utf8,
} from "./metadata-fixtures.test-support.js";

const AUDIO_FRAME = [0xff, 0xfb, 0x50, 0xc0];

describe("isMp3", () => {
  it("recognises an ID3v2 tag or an MPEG frame sync at the start", () => {
    expect(isMp3(id3Tag([]))).toBe(true);
    expect(isMp3(Uint8Array.from(AUDIO_FRAME))).toBe(true);
    expect(isMp3(Uint8Array.from([0xff, 0x00]))).toBe(false);
    expect(isMp3(Uint8Array.from([0xff]))).toBe(false);
  });
});

describe("readMp3Metadata", () => {
  it("returns nothing for audio without tags", () => {
    expect(readMp3Metadata(Uint8Array.from(AUDIO_FRAME))).toEqual([]);
  });

  it("decodes ID3v2.3 text frames in every encoding and stops at padding", () => {
    const tag = id3Tag([
      { id: "TIT2", data: bytesOf([0], latin1("Gizmo one")) },
      { id: "TPE1", data: bytesOf([1, 0xff, 0xfe], utf16("Gizmo two", true)) },
      { id: "TALB", data: bytesOf([1, 0xfe, 0xff], utf16("Gizmo three")) },
      { id: "TCOM", data: bytesOf([2], utf16("Gizmo four")) },
      { id: "TXXX", data: bytesOf([3], utf8("label"), [0], utf8("Gizmo five")) },
      { id: "COMM", data: bytesOf([0], latin1("eng"), [0], latin1("Gizmo six")) },
    ]);
    expect(readMp3Metadata(bytesOf(tag, new Uint8Array(8), AUDIO_FRAME))).toEqual([
      "TIT2: Gizmo one",
      "TPE1: Gizmo two",
      "TALB: Gizmo three",
      "TCOM: Gizmo four",
      "TXXX: label Gizmo five",
      "COMM: eng Gizmo six",
    ]);
  });

  it("keeps only the printable runs of binary frames", () => {
    const tag = id3Tag([{ id: "PRIV", data: bytesOf(latin1("gizmo.owner"), [0, 1, 2, 3]) }]);
    expect(readMp3Metadata(tag)).toEqual(["PRIV: gizmo.owner"]);
  });

  it("reads ID3v2.4 syncsafe frame sizes and ID3v2.2 three-character frames", () => {
    const v24 = id3Tag([{ id: "TIT2", data: bytesOf([3], utf8("Gizmo".repeat(30))) }], 4);
    expect(readMp3Metadata(v24)).toEqual([`TIT2: ${"Gizmo".repeat(30)}`]);
    const v22 = id3v22Tag([{ id: "TT2", data: bytesOf([0], latin1("Gizmo old")) }]);
    expect(readMp3Metadata(v22)).toEqual(["TT2: Gizmo old"]);
  });

  it("reads an unsynchronised tag or one with an extended header as printable runs", () => {
    const tag = id3Tag([{ id: "TIT2", data: bytesOf([0], latin1("Gizmo")) }], 3, 0x80);
    expect(readMp3Metadata(tag)).toEqual(["ID3: TIT2", "ID3: Gizmo"]);
  });

  it("reads the ID3v1 trailer", () => {
    expect(readMp3Metadata(bytesOf(AUDIO_FRAME, id3v1Trailer("Gizmo song")))).toEqual([
      "ID3v1: Gizmo song",
    ]);
  });

  it("fails when the tag or a frame runs past the end", () => {
    const tag = id3Tag([{ id: "TIT2", data: bytesOf([0], latin1("Gizmo")) }]);
    expect(() => readMp3Metadata(tag.subarray(0, tag.length - 2))).toThrow(MetadataFormatError);
    const frameTooLong = bytesOf(
      latin1("ID3"),
      [3, 0, 0],
      syncsafe(11),
      latin1("TIT2"),
      [0, 0, 0, 99, 0, 0],
      [0],
    );
    expect(() => readMp3Metadata(frameTooLong)).toThrow(MetadataFormatError);
  });
});
