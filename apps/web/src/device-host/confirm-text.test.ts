import { describe, expect, it } from "vitest";

import { splitAtCode } from "./confirm-text.js";

describe("splitAtCode", () => {
  it("DM-09 splits the sentence around the code", () => {
    expect(splitAtCode("Come back with the code AB3K9Q.", "AB3K9Q")).toEqual({
      before: "Come back with the code ",
      after: ".",
    });
  });

  it("DM-09 splits at the last place the code stands", () => {
    expect(splitAtCode("AB3K9Q is the code AB3K9Q", "AB3K9Q")).toEqual({
      before: "AB3K9Q is the code ",
      after: "",
    });
  });

  it("DM-09 returns a sentence without the code, and an empty code, whole", () => {
    expect(splitAtCode("No code here.", "AB3K9Q")).toEqual({ before: "No code here.", after: "" });
    expect(splitAtCode("No code here.", "")).toEqual({ before: "No code here.", after: "" });
  });
});
