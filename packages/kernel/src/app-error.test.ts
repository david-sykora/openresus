import { describe, expect, it } from "vitest";

import { AppError } from "./app-error.js";

type SampleCode = "FIRST" | "SECOND";

class SampleError extends AppError<SampleCode> {}

class SpecialSampleError extends SampleError {}

describe("AppError", () => {
  it("TS-21 is an Error with a message and the typed code of the subclass", () => {
    const error = new SampleError("FIRST", "first failed");

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("first failed");
    expect(error.code).toBe("FIRST");
  });

  it("TS-21 is recognised with instanceof AppError for every subclass", () => {
    expect(new SampleError("SECOND", "x")).toBeInstanceOf(AppError);
    expect(new SampleError("SECOND", "x")).toBeInstanceOf(SampleError);
    expect(new SpecialSampleError("FIRST", "x")).toBeInstanceOf(AppError);
    expect(new SpecialSampleError("FIRST", "x")).toBeInstanceOf(SampleError);
    expect(new Error("plain")).not.toBeInstanceOf(AppError);
  });

  it("TS-21 sets name from the class that was constructed", () => {
    expect(new SampleError("FIRST", "x").name).toBe("SampleError");
    expect(new SpecialSampleError("FIRST", "x").name).toBe("SpecialSampleError");
  });

  it("TS-21 keeps a stack trace that names the subclass", () => {
    expect(new SampleError("FIRST", "x").stack).toContain("SampleError");
  });

  it("TS-21 can be thrown and caught by its code", () => {
    const thrower = (): never => {
      throw new SampleError("SECOND", "second failed");
    };

    expect(thrower).toThrow(SampleError);
    expect(thrower).toThrow("second failed");
  });
});
