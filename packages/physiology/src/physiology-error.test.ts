import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { PhysiologyError } from "./physiology-error.js";

describe("PhysiologyError", () => {
  it("is a project error with a typed code and its own name", () => {
    const error = new PhysiologyError("UNKNOWN_RHYTHM", "No rhythm 'x'");

    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("UNKNOWN_RHYTHM");
    expect(error.name).toBe("PhysiologyError");
    expect(error.message).toBe("No rhythm 'x'");
  });
});
