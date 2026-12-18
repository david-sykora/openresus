import { describe, expect, it } from "vitest";

import { parseBearerToken } from "./bearer-token.js";

describe("parseBearerToken", () => {
  it("returns the token of a bearer header", () => {
    expect(parseBearerToken("Bearer abc_DEF-123")).toBe("abc_DEF-123");
  });

  it("accepts the scheme in any letter case", () => {
    expect(parseBearerToken("bearer abc")).toBe("abc");
    expect(parseBearerToken("BEARER abc")).toBe("abc");
  });

  it("returns undefined when there is no header", () => {
    expect(parseBearerToken(undefined)).toBeUndefined();
  });

  it.each([
    ["an empty header", ""],
    ["only the scheme", "Bearer"],
    ["an empty token", "Bearer "],
    ["another scheme", "Basic abc"],
    ["no scheme", "abc"],
    ["two tokens", "Bearer a b"],
    ["a doubled space", "Bearer  abc"],
    ["a tab instead of a space", "Bearer\tabc"],
  ])("returns undefined for %s", (_name, header) => {
    expect(parseBearerToken(header)).toBeUndefined();
  });
});
