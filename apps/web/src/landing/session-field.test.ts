import { describe, expect, it } from "vitest";

import { normaliseSessionCode } from "./join-session.js";
import { sessionFieldValue } from "./session-field.js";

describe("session code field", () => {
  it("trims, upper-cases and keeps six characters", () => {
    expect(normaliseSessionCode("  ab3k9q ")).toBe("AB3K9Q");
    expect(sessionFieldValue(" ab3k9q extra")).toBe("AB3K9Q");
  });

  it("LN-28 keeps a code typed character by character and cuts it at six characters", () => {
    let field = "";
    for (const key of "ab3k9qx7") {
      field = sessionFieldValue(field + key);
    }
    expect(field).toBe("AB3K9Q");
  });

  it("LN-28 removes the spaces of a pasted code and upper-cases it", () => {
    expect(sessionFieldValue(" ab 3k\t9q \n")).toBe("AB3K9Q");
    expect(sessionFieldValue("")).toBe("");
  });

  it("LN-28 keeps a link that a scanner types character by character, complete and upper-cased", () => {
    const link = "http://10.42.0.1/d/ab3k9q/monitor-b8";
    let field = "";
    for (const key of link) {
      field = sessionFieldValue(field + key);
    }
    expect(field).toBe("HTTP://10.42.0.1/D/AB3K9Q/MONITOR-B8");
  });

  it("LN-28 treats a value with any character beyond letters and digits as a link candidate", () => {
    expect(sessionFieldValue("http:")).toBe("HTTP:");
    expect(sessionFieldValue("a.b.c.d.e.f.g")).toBe("A.B.C.D.E.F.G");
    expect(sessionFieldValue("/d/ab")).toBe("/D/AB");
    expect(sessionFieldValue("abcdefg")).toBe("ABCDEF");
  });

  it("LN-28 cuts a link candidate at 200 characters", () => {
    const long = `http://h/${"a".repeat(300)}`;
    expect(sessionFieldValue(long)).toHaveLength(200);
    expect(sessionFieldValue(long.slice(0, 200))).toHaveLength(200);
    expect(sessionFieldValue(`${"a/".repeat(99)}ab`)).toHaveLength(200);
    expect(sessionFieldValue(`${"a/".repeat(99)}abc`)).toHaveLength(200);
  });
});
