import { describe, expect, it } from "vitest";

import { parseAllowedLicenses } from "./allowed-licenses.js";
import { LicenseCheckError } from "./errors.js";

const SOURCE = "allowed.json";

describe("parseAllowedLicenses", () => {
  it("returns the identifiers lower-cased", () => {
    const allowed = parseAllowedLicenses(SOURCE, '{"licenses":["MIT","Apache-2.0"]}');
    expect([...allowed]).toEqual(["mit", "apache-2.0"]);
  });

  it("accepts an optional $comment", () => {
    expect(parseAllowedLicenses(SOURCE, '{"$comment":"why","licenses":["MIT"]}').size).toBe(1);
  });

  it("rejects an empty list", () => {
    expect(() => parseAllowedLicenses(SOURCE, '{"licenses":[]}')).toThrow(
      /must list at least one licence/,
    );
  });

  it("rejects duplicates, ignoring case", () => {
    expect(() => parseAllowedLicenses(SOURCE, '{"licenses":["MIT","mit"]}')).toThrow(
      /more than once/,
    );
  });

  it.each([
    ["an expression", "MIT OR ISC"],
    ["an operator", "OR"],
    ["an empty string", ""],
    ["parentheses", "(MIT)"],
  ])("rejects %s as an entry", (_description, entry) => {
    expect(() => parseAllowedLicenses(SOURCE, JSON.stringify({ licenses: [entry] }))).toThrow(
      LicenseCheckError,
    );
  });

  it("rejects unknown properties and a missing list", () => {
    expect(() => parseAllowedLicenses(SOURCE, '{"licenses":["MIT"],"extra":1}')).toThrow(
      LicenseCheckError,
    );
    expect(() => parseAllowedLicenses(SOURCE, "{}")).toThrow(LicenseCheckError);
  });
});
