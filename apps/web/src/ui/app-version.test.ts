import { describe, expect, it } from "vitest";

import { versionFrom, webVersion } from "./app-version.js";

describe("web version", () => {
  it("uses the injected version", () => {
    expect(versionFrom(() => "1.2.3")).toBe("1.2.3");
    expect(webVersion()).toBe("0.0.0");
  });

  it("uses 0.0.0 when the define is missing and rethrows other failures", () => {
    expect(
      versionFrom(() => {
        throw new ReferenceError("missing");
      }),
    ).toBe("0.0.0");
    expect(() =>
      versionFrom(() => {
        throw new Error("broken");
      }),
    ).toThrow(Error);
  });
});
