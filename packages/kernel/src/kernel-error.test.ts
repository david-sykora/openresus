import { describe, expect, it } from "vitest";

import { AppError } from "./app-error.js";
import { KernelError } from "./kernel-error.js";

describe("KernelError", () => {
  it("is an Error with name, message and typed code", () => {
    const error = new KernelError("INVALID_RANGE", "bad range");

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(KernelError);
    expect(error.name).toBe("KernelError");
    expect(error.message).toBe("bad range");
    expect(error.code).toBe("INVALID_RANGE");
  });

  it("TS-21 is an AppError", () => {
    expect(new KernelError("INVALID_SEED", "bad seed")).toBeInstanceOf(AppError);
  });

  it("keeps a stack trace", () => {
    expect(new KernelError("EMPTY_CHOICE", "empty").stack).toContain("KernelError");
  });
});
