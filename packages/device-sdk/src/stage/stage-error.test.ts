import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { StageError } from "./stage-error.js";

describe("StageError", () => {
  it("is an AppError and an Error", () => {
    const error = new StageError("INVALID_VIEWPORT", "bad viewport");
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(StageError);
  });

  it("keeps the typed code, the message and the class name", () => {
    const error = new StageError("MISSING_STAGE", "no stage");
    expect(error.code).toBe("MISSING_STAGE");
    expect(error.message).toBe("no stage");
    expect(error.name).toBe("StageError");
  });
});
