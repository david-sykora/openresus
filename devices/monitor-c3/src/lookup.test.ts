import { describe, expect, it } from "vitest";

import { entryOf } from "./lookup.js";

describe("lookup of a record entry", () => {
  it("reads the entry of a key of a closed key type", () => {
    const table: Readonly<Record<"one" | "two", number>> = { one: 1, two: 2 };
    expect(entryOf(table, "one")).toBe(1);
    expect(entryOf(table, "two")).toBe(2);
  });
});
