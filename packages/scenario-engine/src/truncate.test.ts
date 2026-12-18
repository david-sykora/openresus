import { describe, expect, it } from "vitest";

import { truncateText } from "./truncate.js";

describe("truncateText", () => {
  it.each([
    ["abc", 3, "abc"],
    ["abc", 5, "abc"],
    ["abcd", 3, "ab…"],
    ["abcdef", 1, "…"],
    ["", 4, ""],
  ])("cuts %j to %d characters: %j", (text, limit, expected) => {
    expect(truncateText(text, limit)).toBe(expected);
  });

  it("the result never has more characters than the limit", () => {
    for (let limit = 1; limit < 20; limit += 1) {
      expect(truncateText("x".repeat(50), limit).length).toBe(limit);
    }
  });
});
