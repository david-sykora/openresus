import { describe, expect, it } from "vitest";

import { lookupEntry, tableOf } from "./lookup.js";

describe("lookup tables", () => {
  it("reads the entry of a key from a table made from a record", () => {
    const table = tableOf<number>({ one: 1, two: 2 });
    expect(lookupEntry(table, "one")).toBe(1);
    expect(lookupEntry(table, "two")).toBe(2);
  });

  it("throws for a key the table was not made for", () => {
    const table = tableOf<number>({ one: 1 });
    expect(() => lookupEntry(table, "three")).toThrow('no entry for "three"');
  });
});
