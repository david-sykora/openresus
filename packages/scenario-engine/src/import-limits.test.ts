import { describe, expect, it } from "vitest";

import { MAX_LIST_ITEMS, MAX_YAML_DEPTH, MAX_YAML_TOKENS } from "./import-limits.js";

describe("the limits of an imported file", () => {
  it("SI-02 are the numbers the import refuses a file at", () => {
    expect([MAX_YAML_TOKENS, MAX_YAML_DEPTH, MAX_LIST_ITEMS]).toEqual([30_000, 32, 50]);
  });
});
