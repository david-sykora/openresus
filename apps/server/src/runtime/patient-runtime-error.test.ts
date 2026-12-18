import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { PatientRuntimeError } from "./patient-runtime-error.js";

describe("PatientRuntimeError", () => {
  it("is an AppError with a machine-readable code", () => {
    const error = new PatientRuntimeError("MISSING_INITIAL_PRESET", "no preset");

    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("MISSING_INITIAL_PRESET");
    expect(error.message).toBe("no preset");
  });
});
