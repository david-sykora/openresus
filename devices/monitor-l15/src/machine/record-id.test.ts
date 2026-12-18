import { afterEach, describe, expect, it, vi } from "vitest";

import { recordIdFromEpochMs } from "./record-id.js";

describe("recordIdFromEpochMs", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("L15-PWR-005 writes the power-on time as MMDDYYhhmmss", () => {
    expect(recordIdFromEpochMs(Date.UTC(2026, 0, 2, 3, 4, 5))).toBe("010226030405");
  });

  it("L15-PWR-005 OQ-223 takes the local date and time of the host", () => {
    vi.stubEnv("TZ", "Europe/Prague");
    expect(recordIdFromEpochMs(Date.UTC(2026, 11, 31, 23, 30, 0))).toBe("010127003000");
  });
});
