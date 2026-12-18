import { describe, expect, it } from "vitest";

import { IsoTimestampSchema } from "./timestamps.js";

describe("IsoTimestampSchema", () => {
  it("accepts the shape toISOString produces", () => {
    const value = new Date(Date.UTC(2026, 9, 11, 16, 14, 0, 7)).toISOString();
    expect(IsoTimestampSchema.parse(value)).toBe("2026-10-11T16:14:00.007Z");
  });

  it("rejects other shapes, so stored timestamps always compare as text", () => {
    const rejected = [
      "2026-10-11T16:14:00Z",
      "2026-10-11T16:14:00.0Z",
      "2026-10-11T16:14:00.0000Z",
      "2026-10-11T16:14:00.000+02:00",
      "2026-10-11 16:14:00.000",
      "2026-10-11",
      "2026-13-11T16:14:00.000Z",
      "",
    ];
    for (const value of rejected) {
      expect(IsoTimestampSchema.safeParse(value).success, value).toBe(false);
    }
  });
});
