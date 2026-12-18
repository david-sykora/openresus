import { afterEach, describe, expect, it, vi } from "vitest";

import { clockText } from "./clock-text.js";

const EPOCH_16_14_03 = Date.UTC(2026, 9, 11, 16, 14, 3, 900);

describe("clockText", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("L15-SCR-011 shows the real time as HH:MM:SS", () => {
    expect(clockText("realTime", EPOCH_16_14_03, 0, 0)).toBe("16:14:03");
  });

  it.each([
    ["Europe/Prague", EPOCH_16_14_03, "18:14:03"],
    ["Europe/Prague", Date.UTC(2026, 0, 1, 23, 30, 0), "00:30:00"],
    ["America/New_York", EPOCH_16_14_03, "12:14:03"],
    ["Asia/Kolkata", EPOCH_16_14_03, "21:44:03"],
  ])("L15-SCR-011 OQ-242 shows the local time of the zone %s", (zone, epochMs, text) => {
    vi.stubEnv("TZ", zone);
    expect(clockText("realTime", epochMs, 0, 0)).toBe(text);
  });

  it("L15-SCR-011 the elapsed time does not depend on the time zone", () => {
    vi.stubEnv("TZ", "Asia/Kolkata");
    expect(clockText("elapsed", EPOCH_16_14_03, 10_000, 4000)).toBe("00:00:06");
  });

  it("L15-SCR-011 pads hours, minutes and seconds with zeros", () => {
    expect(clockText("realTime", Date.UTC(2026, 0, 1, 1, 2, 3), 0, undefined)).toBe("01:02:03");
  });

  it("L15-SCR-011 shows the time since power on in elapsed mode", () => {
    expect(clockText("elapsed", EPOCH_16_14_03, 3_723_000, 0)).toBe("01:02:03");
    expect(clockText("elapsed", EPOCH_16_14_03, 10_000, 4000)).toBe("00:00:06");
  });

  it("L15-SCR-011 shows zero elapsed time while there is no power on", () => {
    expect(clockText("elapsed", EPOCH_16_14_03, 9000, undefined)).toBe("00:00:00");
  });

  it("L15-SCR-011 counts hours beyond 24 in elapsed mode", () => {
    expect(clockText("elapsed", 0, 25 * 3_600_000, 0)).toBe("25:00:00");
  });

  it("L15-SCR-011 handles a wall clock before the epoch", () => {
    expect(clockText("realTime", -1000, 0, 0)).toBe("23:59:59");
  });
});
