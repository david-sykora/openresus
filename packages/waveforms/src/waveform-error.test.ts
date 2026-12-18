import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { WaveformError } from "./waveform-error.js";

describe("WaveformError", () => {
  it("is a project error with a typed code and its own name", () => {
    const error = new WaveformError("UNKNOWN_GENERATOR", "No generator 'x'");

    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("UNKNOWN_GENERATOR");
    expect(error.name).toBe("WaveformError");
    expect(error.message).toBe("No generator 'x'");
  });

  it("carries the code of an invalid sampling input", () => {
    const error = new WaveformError("INVALID_SAMPLE_INPUT", "lead: Invalid option");

    expect(error.code).toBe("INVALID_SAMPLE_INPUT");
    expect(error.message).toBe("lead: Invalid option");
  });
});
