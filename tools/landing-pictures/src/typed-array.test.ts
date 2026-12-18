import { describe, expect, it } from "vitest";

import { setValue, valueAt } from "./typed-array.js";

describe("typed array helpers", () => {
  it("writes one element and reads it back, 0 outside the array", () => {
    const bytes = new Uint8Array(3);
    setValue(bytes, 1, 200);
    expect([...bytes]).toEqual([0, 200, 0]);
    expect(valueAt(bytes, 1)).toBe(200);
    expect(valueAt(bytes, 3)).toBe(0);
    expect(valueAt(bytes, -1)).toBe(0);
  });

  it("works for 32 bit values", () => {
    const values = new Int32Array(2);
    setValue(values, 0, 8_000_000);
    expect(valueAt(values, 0)).toBe(8_000_000);
  });
});
