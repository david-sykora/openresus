import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { I18nError } from "./errors.js";

describe("I18nError", () => {
  it("TS-21 is an AppError and an Error", () => {
    const error = new I18nError("INVALID_LOCALE", "bad locale");

    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(I18nError);
  });

  it("TS-21 has the name, message and typed code it was created with", () => {
    const error = new I18nError("INVALID_DATE", "bad date");

    expect(error.name).toBe("I18nError");
    expect(error.message).toBe("bad date");
    expect(error.code).toBe("INVALID_DATE");
  });
});
