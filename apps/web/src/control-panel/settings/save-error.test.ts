import { describe, expect, it } from "vitest";

import { saveErrorKind } from "./save-error.js";

import type { ApiFailure } from "./profile-api.js";

function kindOf(code: ApiFailure["code"]): string {
  return saveErrorKind({ code, message: undefined });
}

describe("save error kinds", () => {
  it("ST-06 keeps the codes the form words and folds the others into unexpected", () => {
    expect(kindOf("network")).toBe("network");
    expect(kindOf("sessionEnded")).toBe("sessionEnded");
    expect(kindOf("notFound")).toBe("notFound");
    expect(kindOf("invalidPayload")).toBe("invalidPayload");
    expect(kindOf("conflict")).toBe("conflict");
    expect(kindOf("unauthorized")).toBe("unexpected");
    expect(kindOf("rateLimited")).toBe("unexpected");
    expect(kindOf("internal")).toBe("unexpected");
    expect(kindOf("protocolMismatch")).toBe("unexpected");
    expect(kindOf("unexpected")).toBe("unexpected");
  });
});
