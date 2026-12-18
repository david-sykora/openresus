import { describe, expect, it } from "vitest";

import { PREFERS_LIGHT_QUERY, resolveTheme } from "./resolve-theme.js";

describe("theme resolver", () => {
  it("follows a light operating system without a stored choice", () => {
    expect(resolveTheme(undefined, true)).toBe("light");
  });

  it("follows a dark operating system without a stored choice", () => {
    expect(resolveTheme(undefined, false)).toBe("dark");
  });

  it("lets a stored dark choice win over a light operating system", () => {
    expect(resolveTheme("dark", true)).toBe("dark");
  });

  it("lets a stored light choice win over a dark operating system", () => {
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("asks for the light colour scheme", () => {
    expect(PREFERS_LIGHT_QUERY).toBe("(prefers-color-scheme: light)");
  });
});
