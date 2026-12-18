import { describe, expect, it } from "vitest";

import { resolveClientAddress } from "./client-address.js";

const SOCKET = "10.0.0.1";

describe("resolveClientAddress", () => {
  it("uses the socket address when proxies are not trusted, whatever the header says", () => {
    expect(resolveClientAddress(SOCKET, "203.0.113.9", false)).toBe(SOCKET);
    expect(resolveClientAddress(SOCKET, undefined, false)).toBe(SOCKET);
  });

  it("uses the socket address when trusted but the header is missing or empty", () => {
    expect(resolveClientAddress(SOCKET, undefined, 1)).toBe(SOCKET);
    expect(resolveClientAddress(SOCKET, " , ", 1)).toBe(SOCKET);
  });

  it("with one trusted hop takes the last forwarded entry", () => {
    expect(resolveClientAddress(SOCKET, "203.0.113.9", 1)).toBe("203.0.113.9");
    expect(resolveClientAddress(SOCKET, "198.51.100.7, 203.0.113.9", 1)).toBe("203.0.113.9");
  });

  it("with two trusted hops looks one entry further back", () => {
    expect(resolveClientAddress(SOCKET, "198.51.100.7, 203.0.113.9", 2)).toBe("198.51.100.7");
  });

  it("falls back to the first entry when fewer entries exist than hops", () => {
    expect(resolveClientAddress(SOCKET, "203.0.113.9", 5)).toBe("203.0.113.9");
  });

  it("ignores whitespace around entries", () => {
    expect(resolveClientAddress(SOCKET, "  198.51.100.7 ,203.0.113.9  ", 1)).toBe("203.0.113.9");
  });
});
