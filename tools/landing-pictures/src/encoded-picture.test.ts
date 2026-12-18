import { describe, expect, it } from "vitest";

import {
  decodeCorners,
  decodeEncodedPicture,
  decodeMaskReading,
  maskArgument,
} from "./encoded-picture.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

describe("decodeEncodedPicture", () => {
  it("decodes the base64 text of the browser into bytes", () => {
    expect([
      ...decodeEncodedPicture({ base64: Buffer.from([1, 2, 3, 255]).toString("base64") }),
    ]).toEqual([1, 2, 3, 255]);
  });

  it.each([
    ["no object", "AAAA"],
    ["no text", { base64: 5 }],
    ["text that is not base64", { base64: "not base64!" }],
    ["an extra field", { base64: "AAAA", more: 1 }],
    ["a missing field", {}],
  ])("refuses %s", (_name, value) => {
    expect(() => decodeEncodedPicture(value)).toThrow(LandingPicturesError);
  });
});

describe("decodeMaskReading", () => {
  it("decodes the size and the bytes of the browser", () => {
    const reading = decodeMaskReading({
      width: 2,
      height: 2,
      bytes: Buffer.from([0, 255, 128, 0]).toString("base64"),
    });
    expect(reading.width).toBe(2);
    expect(reading.height).toBe(2);
    expect([...reading.bytes]).toEqual([0, 255, 128, 0]);
  });

  it.each([
    ["a zero width", { width: 0, height: 2, bytes: "AAAA" }],
    ["a fractional height", { width: 2, height: 1.5, bytes: "AAAA" }],
    ["no bytes", { width: 2, height: 2 }],
    ["bytes that are not base64", { width: 2, height: 2, bytes: "%%%" }],
    ["fewer bytes than pixels", { width: 2, height: 2, bytes: "AAA=" }],
  ])("refuses %s", (_name, value) => {
    expect(() => decodeMaskReading(value)).toThrow(LandingPicturesError);
  });

  it("the argument for the browser is the same bytes as base64 text", () => {
    const bytes = Uint8Array.from([0, 17, 255]);
    expect([...Buffer.from(maskArgument(bytes), "base64")]).toEqual([0, 17, 255]);
  });
});

describe("decodeCorners", () => {
  const corner = { red: 250, green: 250, blue: 250 };

  it("decodes the four corner colours", () => {
    expect(decodeCorners({ corners: [corner, corner, corner, corner] })).toHaveLength(4);
  });

  it.each([
    ["three corners", { corners: [corner, corner, corner] }],
    ["a channel above 255", { corners: [corner, corner, corner, { ...corner, red: 256 }] }],
    ["no corners", {}],
  ])("refuses %s", (_name, value) => {
    expect(() => decodeCorners(value)).toThrow(LandingPicturesError);
  });
});
