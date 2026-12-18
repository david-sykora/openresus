import { describe, expect, it } from "vitest";

import { beforeSend, maskAddress } from "./mask-address.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const TOKEN = "Zk3-_Q9x".repeat(6).slice(0, 43);
const WEBSITE_ID = "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11";

describe("maskAddress", () => {
  it.each([
    ["/", "/"],
    ["/d/K7M2QX", "/d/:code"],
    ["/d/K7M2QX/", "/d/:code"],
    ["/d/K7M2QX/monitor-l15", "/d/:code/:deviceId"],
    ["/d/K7M2QX/monitor-l15/extra", "/d/:code/:deviceId"],
    [`/control/${SESSION_ID}`, "/control/:sessionId"],
    [`/control/${SESSION_ID}/setup`, "/control/:sessionId/setup"],
    [`/control/${SESSION_ID}/setup/more`, "/control/:sessionId/setup"],
    [`/dev/instructor/${SESSION_ID}`, "/dev/instructor/:sessionId"],
    ["/dev/ui", "/dev/ui"],
    ["/dev/layout/monitor-l15", "/dev/layout/monitor-l15"],
    ["/d", "/d"],
    ["/control", "/control"],
  ])("AN-06 rewrites the path %s to %s", (address, expected) => {
    expect(maskAddress(address)).toBe(expected);
  });

  it("AN-06 removes the query and the fragment", () => {
    expect(maskAddress("/d/K7M2QX?sound=off")).toBe("/d/:code");
    expect(maskAddress(`/control/${SESSION_ID}#t=${TOKEN}`)).toBe("/control/:sessionId");
    expect(maskAddress("/?a=1#how")).toBe("/");
    expect(maskAddress(`/control/${SESSION_ID}/setup?page=more#t=${TOKEN}`)).toBe(
      "/control/:sessionId/setup",
    );
  });

  it("AN-06 keeps the origin of an absolute address and masks its path", () => {
    expect(maskAddress(`https://sim.example.org/control/${SESSION_ID}?x=1#t=${TOKEN}`)).toBe(
      "https://sim.example.org/control/:sessionId",
    );
    expect(maskAddress("https://www.example.com/search?q=training")).toBe(
      "https://www.example.com/search",
    );
  });

  it("AN-06 leaves an empty address (no referrer) empty", () => {
    expect(maskAddress("")).toBe("");
  });

  it("AN-06 reports an address that cannot be read", () => {
    expect(maskAddress("http://")).toBeUndefined();
  });
});

describe("beforeSend", () => {
  const payload = {
    website: WEBSITE_ID,
    hostname: "sim.example.org",
    language: "cs",
    screen: "1920x1080",
    title: "OpenResus",
    url: `/control/${SESSION_ID}?x=1#t=${TOKEN}`,
    referrer: "https://sim.example.org/d/K7M2QX/monitor-l15",
  };

  it("AN-06 masks url and referrer and keeps the other fields, the website id included", () => {
    expect(beforeSend("event", payload)).toEqual({
      ...payload,
      url: "/control/:sessionId",
      referrer: "https://sim.example.org/d/:code/:deviceId",
    });
  });

  it("AN-06 does not change the payload it was given", () => {
    const original = { ...payload };
    beforeSend("event", payload);
    expect(payload).toEqual(original);
  });

  it("AN-06 treats every kind of payload alike", () => {
    for (const type of ["event", "identify", "error", 7, undefined]) {
      expect(beforeSend(type, { url: "/d/K7M2QX" })).toEqual({ url: "/d/:code" });
    }
  });

  it("AN-06 passes a payload without an address field", () => {
    expect(beforeSend("event", { name: "x", data: { count: 2 } })).toEqual({
      name: "x",
      data: { count: 2 },
    });
  });

  it("AN-06 cancels a payload that is not a record", () => {
    for (const value of [undefined, null, "text", 3, ["/d/K7M2QX"]]) {
      expect(beforeSend("event", value)).toBe(false);
    }
  });

  it("AN-06 cancels a payload whose address cannot be read", () => {
    expect(beforeSend("event", { url: "http://" })).toBe(false);
  });

  it("AN-06 cancels a payload with a session code in a path that no rule masks", () => {
    expect(beforeSend("event", { url: "/other/K7M2QX" })).toBe(false);
    expect(beforeSend("event", { referrer: "/x/ABCDEF/y" })).toBe(false);
  });

  it("AN-06 cancels a session code typed in lower case, because the code is case-insensitive", () => {
    expect(beforeSend("event", { url: "/other/k7m2qx" })).toBe(false);
  });

  it("AN-06 keeps a path segment that only looks like a session code by its length or characters", () => {
    expect(beforeSend("event", { url: "/other/K7M2QXA" })).toEqual({ url: "/other/K7M2QXA" });
    expect(beforeSend("event", { url: "/other/K7M2Q0" })).toEqual({ url: "/other/K7M2Q0" });
  });

  it("AN-06 cancels a payload that holds a token in any field", () => {
    expect(beforeSend("event", { url: "/", data: { value: TOKEN } })).toBe(false);
    expect(beforeSend("error", { url: "/", message: `failed with ${TOKEN}.` })).toBe(false);
    expect(beforeSend("event", { url: `/other/${TOKEN}` })).toBe(false);
  });

  it("AN-06 does not mistake a longer or shorter run of characters for a token", () => {
    expect(beforeSend("event", { url: `/${TOKEN}x` })).toEqual({ url: `/${TOKEN}x` });
    expect(beforeSend("event", { url: `/${TOKEN.slice(1)}` })).toEqual({
      url: `/${TOKEN.slice(1)}`,
    });
  });

  it("AN-06 cancels a payload that holds a #t= fragment or a session id in a field", () => {
    expect(beforeSend("event", { url: "/", title: "back to #t=abc" })).toBe(false);
    expect(beforeSend("event", { url: "/", data: { id: SESSION_ID } })).toBe(false);
  });

  it("AN-06 cancels a payload that cannot be written out", () => {
    const cyclic: Record<string, unknown> = { url: "/" };
    cyclic["self"] = cyclic;
    expect(beforeSend("event", cyclic)).toBe(false);
  });
});
