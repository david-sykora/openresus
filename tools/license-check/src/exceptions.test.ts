import { describe, expect, it } from "vitest";

import { LicenseCheckError } from "./errors.js";
import { exceptionApplies, parseExceptions } from "./exceptions.js";

import type { LicenceException } from "./exceptions.js";

const SOURCE = "exceptions.json";

const EXCEPTION: LicenceException = {
  name: "left-pad",
  versionRange: "^1.2.0",
  license: "WTFPL",
  reason: "verified permissive, see upstream LICENSE",
};

describe("parseExceptions", () => {
  it("reads valid exceptions", () => {
    const text = JSON.stringify({ exceptions: [EXCEPTION] });
    expect(parseExceptions(SOURCE, text)).toEqual([EXCEPTION]);
  });

  it("accepts an empty list and a $comment", () => {
    expect(parseExceptions(SOURCE, '{"$comment":"none","exceptions":[]}')).toEqual([]);
  });

  it.each(["name", "versionRange", "license", "reason"])("requires %s", (property) => {
    const entry = Object.fromEntries(Object.entries(EXCEPTION).filter(([key]) => key !== property));
    expect(() => parseExceptions(SOURCE, JSON.stringify({ exceptions: [entry] }))).toThrow(
      LicenseCheckError,
    );
  });

  it("rejects an empty reason", () => {
    const text = JSON.stringify({ exceptions: [{ ...EXCEPTION, reason: "" }] });
    expect(() => parseExceptions(SOURCE, text)).toThrow(LicenseCheckError);
  });

  it("rejects an invalid version range", () => {
    const text = JSON.stringify({ exceptions: [{ ...EXCEPTION, versionRange: "not a range" }] });
    expect(() => parseExceptions(SOURCE, text)).toThrow(/valid semver range/);
  });

  it("rejects unknown properties", () => {
    const text = JSON.stringify({ exceptions: [{ ...EXCEPTION, extra: true }] });
    expect(() => parseExceptions(SOURCE, text)).toThrow(LicenseCheckError);
  });
});

describe("exceptionApplies", () => {
  const pkg = { name: "left-pad", version: "1.2.3", license: "WTFPL" };

  it("applies to the same name, a version in range and the same licence", () => {
    expect(exceptionApplies(EXCEPTION, pkg)).toBe(true);
  });

  it("respects the range boundaries", () => {
    expect(exceptionApplies(EXCEPTION, { ...pkg, version: "1.2.0" })).toBe(true);
    expect(exceptionApplies(EXCEPTION, { ...pkg, version: "1.1.9" })).toBe(false);
    expect(exceptionApplies(EXCEPTION, { ...pkg, version: "2.0.0" })).toBe(false);
  });

  it("does not apply to another package", () => {
    expect(exceptionApplies(EXCEPTION, { ...pkg, name: "right-pad" })).toBe(false);
  });

  it("does not apply when the licence changed", () => {
    expect(exceptionApplies(EXCEPTION, { ...pkg, license: "GPL-2.0-only" })).toBe(false);
  });

  it("does not apply to a version that is not valid semver", () => {
    expect(exceptionApplies(EXCEPTION, { ...pkg, version: "latest" })).toBe(false);
  });
});
