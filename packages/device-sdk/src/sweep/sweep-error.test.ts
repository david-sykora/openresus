import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { SweepError } from "./sweep-error.js";

describe("SweepError", () => {
  it("is an AppError and an Error", () => {
    const error = new SweepError("INVALID_CONFIG", "bad config");
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(SweepError);
  });

  it("keeps the typed code, the message and the class name", () => {
    const error = new SweepError("INVALID_SAMPLES", "bad samples");
    expect(error.code).toBe("INVALID_SAMPLES");
    expect(error.message).toBe("bad samples");
    expect(error.name).toBe("SweepError");
  });

  it("has a code for a marker the source got wrong", () => {
    const error = new SweepError("INVALID_MARKER", "bad marker");
    expect(error.code).toBe("INVALID_MARKER");
  });
});
