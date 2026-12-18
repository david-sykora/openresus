import { describe, expect, it } from "vitest";

import { formatUnusedException, formatViolation } from "./report.js";

describe("formatViolation", () => {
  it("lists name, version, licence, reason and path", () => {
    expect(
      formatViolation({
        name: "@scope/pkg",
        version: "1.2.3",
        license: "GPL-2.0-only",
        path: "node_modules/.pnpm/@scope+pkg@1.2.3/node_modules/@scope/pkg",
        reason: "licence is not on the allow list",
      }),
    ).toBe(
      "@scope/pkg@1.2.3 [GPL-2.0-only]: licence is not on the allow list (path: node_modules/.pnpm/@scope+pkg@1.2.3/node_modules/@scope/pkg)",
    );
  });

  it("omits the path when it is not available", () => {
    expect(
      formatViolation({
        name: "a",
        version: "1.0.0",
        license: "Unknown",
        path: undefined,
        reason: "no licence information",
      }),
    ).toBe("a@1.0.0 [Unknown]: no licence information");
  });
});

describe("formatUnusedException", () => {
  it("names the exception and says what to do", () => {
    expect(
      formatUnusedException({
        name: "a",
        versionRange: "^1.0.0",
        license: "WTFPL",
        reason: "r",
      }),
    ).toBe(
      "unused exception a@^1.0.0 [WTFPL]: no installed package matches; remove it from the exceptions file",
    );
  });
});
