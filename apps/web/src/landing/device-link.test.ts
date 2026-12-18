import { describe, expect, it } from "vitest";

import { sessionCodeFromFieldValue } from "./device-link.js";

describe("sessionCodeFromFieldValue", () => {
  it.each([
    ["http://10.42.0.1/d/AB3K9Q"],
    ["HTTP://10.42.0.1/D/AB3K9Q"],
    ["http://openresus.local/d/ab3k9q/"],
    ["http://localhost/d/AB3K9Q/monitor-b8"],
    ["http://localhost/d/AB3K9Q/monitor-b8/"],
    ["https://example.org:8443/d/AB3K9Q?x=1#y"],
    ["openresus.local/d/AB3K9Q"],
    ["/d/AB3K9Q"],
  ])("LN-29 reads the code AB3K9Q from the link %s", (link) => {
    expect(sessionCodeFromFieldValue(link)).toBe("AB3K9Q");
  });

  it.each([
    ["http://h/d/"],
    ["http://h/d/AB3K9"],
    ["http://h/d/AB3K9QX"],
    ["http://h/d/AB0K9Q"],
    ["http://h/x/AB3K9Q"],
    ["http://h/app/d/AB3K9Q"],
    ["http://h/d/AB3K9Q/a/b"],
    ["http://h/s/AB3K9Q"],
    ["AB3K9Q-"],
    [""],
  ])("LN-29 finds no code in %j", (value) => {
    expect(sessionCodeFromFieldValue(value)).toBeUndefined();
  });

  it.each([["ab3k9q"], ["AB3K9Q"], ["  ab3k9q "]])(
    "LN-29 returns a value that is already a code as is, upper-cased (%j)",
    (value) => {
      expect(sessionCodeFromFieldValue(value)).toBe("AB3K9Q");
    },
  );

  it.each([
    ["http://h/d/AB3K9Q//"],
    ["http://h/d/AB3K9Q/monitor-b8//"],
    ["http://h/d/AB3K9Q//monitor-b8"],
    ["http://u:p@h/d/AB3K9Q"],
    ["http://h h/d/AB3K9Q"],
    ["http://h"],
    ["d/AB3K9Q"],
    ["http://h/d"],
  ])("LN-29 rejects the malformed link %j", (value) => {
    expect(sessionCodeFromFieldValue(value)).toBeUndefined();
  });

  it("LN-29 reads only the path: a code inside the query or the fragment does not count", () => {
    expect(sessionCodeFromFieldValue("/d/AB3K9Q?next=/d/ZZZZZZ/x/y")).toBe("AB3K9Q");
    expect(sessionCodeFromFieldValue("http://h/x?back=/d/AB3K9Q")).toBeUndefined();
    expect(sessionCodeFromFieldValue("http://h/x#/d/AB3K9Q")).toBeUndefined();
  });

  it("LN-29 accepts a host with an IPv6 literal and a port", () => {
    expect(sessionCodeFromFieldValue("http://[fd00::1]:8080/d/AB3K9Q")).toBe("AB3K9Q");
  });
});
