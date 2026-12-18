import { describe, expect, it } from "vitest";

import { defaultProfileId } from "./device-groups.js";

describe("device groups", () => {
  it("uses factory when the model has no session default", () => {
    expect(defaultProfileId({}, "monitor-l15")).toBe("factory");
    expect(defaultProfileId({ "monitor-l15": "aed-training" }, "monitor-l15")).toBe("aed-training");
  });
});
