import { describe, expect, it } from "vitest";

import { isAudible } from "./sound-status.js";

describe("FD-02 sound status", () => {
  it("FD-02 treats only verified as audible", () => {
    expect(isAudible("verified")).toBe(true);
    expect(isAudible("placeholder")).toBe(false);
    expect(isAudible("unsure")).toBe(false);
  });
});
