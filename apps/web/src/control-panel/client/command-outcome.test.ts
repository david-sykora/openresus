import { describe, expect, it } from "vitest";

import { outcomeOf } from "./command-outcome.js";

describe("outcomeOf", () => {
  it("an accepted command is accepted", () => {
    expect(outcomeOf({ ok: true })).toEqual({ ok: true });
  });

  it("a refusal keeps the error code and the text of the server", () => {
    expect(outcomeOf({ ok: false, error: "conflict", message: "wrongPhase" })).toEqual({
      ok: false,
      error: "conflict",
      message: "wrongPhase",
    });
  });

  it("a refusal without a text, or a local failure, has none", () => {
    expect(outcomeOf({ ok: false, error: "conflict" })).toEqual({ ok: false, error: "conflict" });
    expect(outcomeOf({ ok: false, error: "timeout", message: undefined })).toEqual({
      ok: false,
      error: "timeout",
    });
  });
});
