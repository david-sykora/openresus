import { describe, expect, it } from "vitest";

import { extractPlaceholders, findSyntaxError, replacePlaceholders } from "./message.js";

describe("extractPlaceholders", () => {
  it("finds placeholders sorted and without duplicates", () => {
    expect(extractPlaceholders("{b} and {a} and {b}")).toEqual(["a", "b"]);
  });

  it("returns nothing for plain text", () => {
    expect(extractPlaceholders("plain text")).toEqual([]);
    expect(extractPlaceholders("")).toEqual([]);
  });

  it("accepts digits after the first letter", () => {
    expect(extractPlaceholders("{item2}")).toEqual(["item2"]);
  });

  it("ignores text that is not a well-formed placeholder", () => {
    expect(extractPlaceholders("{} { a } {1a} {a-b}")).toEqual([]);
  });
});

describe("findSyntaxError", () => {
  it("accepts plain text and well-formed placeholders", () => {
    expect(findSyntaxError("Hello {name}, you have {count} items")).toBeUndefined();
    expect(findSyntaxError("")).toBeUndefined();
  });

  it("rejects an empty placeholder", () => {
    expect(findSyntaxError("a {} b")).toContain('"{"');
  });

  it("rejects a placeholder with a space or a format hint", () => {
    expect(findSyntaxError("{ name }")).toBeDefined();
    expect(findSyntaxError("{count, plural, one {x} other {y}}")).toBeDefined();
  });

  it("rejects an unmatched closing brace", () => {
    expect(findSyntaxError("a } b")).toContain('"}"');
  });
});

describe("replacePlaceholders", () => {
  it("passes the name and the written placeholder to the replacer", () => {
    const seen: string[] = [];
    const result = replacePlaceholders("a {x} b {y}", (name, placeholder) => {
      seen.push(`${name}=${placeholder}`);
      return name.toUpperCase();
    });
    expect(result).toBe("a X b Y");
    expect(seen).toEqual(["x={x}", "y={y}"]);
  });

  it("keeps text that is not a placeholder", () => {
    expect(replacePlaceholders("{ x } {} $&", () => "!")).toBe("{ x } {} $&");
  });
});
