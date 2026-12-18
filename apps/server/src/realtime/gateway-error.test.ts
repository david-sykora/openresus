import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { GatewayError } from "./gateway-error.js";

describe("GatewayError", () => {
  it("is an AppError with the INVALID_LOG_ENTRY code", () => {
    const error = new GatewayError("INVALID_LOG_ENTRY", "bad entry");
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("INVALID_LOG_ENTRY");
    expect(error.message).toBe("bad entry");
  });
});
