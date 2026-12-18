import { describe, expect, it } from "vitest";

import {
  controlLink,
  controlPath,
  deviceJoinLink,
  isLoopbackHost,
  modelJoinLink,
  silentDeviceLink,
} from "./links.js";

const ORIGIN = "http://192.168.1.20:4173";
const TOKEN = "A".repeat(43);

describe("session links", () => {
  it("builds the absolute device link", () => {
    expect(deviceJoinLink(ORIGIN, "AB3K9Q")).toBe("http://192.168.1.20:4173/d/AB3K9Q");
  });

  it("adds sound=off to the device link", () => {
    expect(silentDeviceLink(deviceJoinLink(ORIGIN, "AB3K9Q"))).toBe(
      "http://192.168.1.20:4173/d/AB3K9Q?sound=off",
    );
  });

  it("builds the link of one device model", () => {
    expect(modelJoinLink(ORIGIN, "AB3K9Q", "monitor-l15")).toBe(
      "http://192.168.1.20:4173/d/AB3K9Q/monitor-l15",
    );
  });

  it("keeps the instructor token in the fragment", () => {
    const path = controlPath("123e4567-e89b-42d3-a456-426614174000", TOKEN);
    const link = controlLink(ORIGIN, "123e4567-e89b-42d3-a456-426614174000", TOKEN);
    expect(path.startsWith("/control/")).toBe(true);
    expect(path.includes(`#t=${TOKEN}`)).toBe(true);
    expect(path.includes("?")).toBe(false);
    expect(link).toBe(`${ORIGIN}${path}`);
    expect(link.includes("?t=")).toBe(false);
  });

  it("treats only loopback hosts as unreachable for a tablet", () => {
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);
    expect(isLoopbackHost("192.168.1.20")).toBe(false);
  });
});
