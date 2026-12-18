import { describe, expect, it } from "vitest";

import { TEST_SESSION_ID } from "../session/fixtures.test-support.js";
import { parseInstructorAddress } from "./instructor-link.js";

const TOKEN = "A".repeat(43);

describe("instructor address", () => {
  it("reads the session from the route and the token from the URL fragment", () => {
    expect(parseInstructorAddress(TEST_SESSION_ID, `#t=${TOKEN}`)).toEqual({
      sessionId: TEST_SESSION_ID,
      token: TOKEN,
    });
  });

  it("accepts the fragment next to other parameters", () => {
    expect(parseInstructorAddress(TEST_SESSION_ID, `#x=1&t=${TOKEN}`)?.token).toBe(TOKEN);
  });

  it("refuses a missing fragment, a missing token and a malformed token", () => {
    expect(parseInstructorAddress(TEST_SESSION_ID, "")).toBeUndefined();
    expect(parseInstructorAddress(TEST_SESSION_ID, "#t=")).toBeUndefined();
    expect(parseInstructorAddress(TEST_SESSION_ID, "#t=short")).toBeUndefined();
    expect(parseInstructorAddress(TEST_SESSION_ID, `#token=${TOKEN}`)).toBeUndefined();
  });

  it("refuses a session ID that is not a UUID or missing", () => {
    expect(parseInstructorAddress("not-a-uuid", `#t=${TOKEN}`)).toBeUndefined();
    expect(parseInstructorAddress(undefined, `#t=${TOKEN}`)).toBeUndefined();
  });
});
