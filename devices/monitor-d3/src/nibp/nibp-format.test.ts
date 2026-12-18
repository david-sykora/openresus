import { afterEach, describe, expect, it, vi } from "vitest";

import { NIBP_NO_RESULT_TIME, resultTimeText } from "./nibp-format.js";

describe("MonitorD3 NIBP texts", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("D3-NBP-001 OQ-2440 the time of a result is HH:MM in 24 h", () => {
    expect(resultTimeText(Date.UTC(2020, 7, 14, 16, 8, 45))).toBe("16:08");
    expect(resultTimeText(Date.UTC(2020, 7, 14, 0, 0, 0))).toBe("00:00");
    expect(resultTimeText(Date.UTC(2020, 7, 14, 23, 59, 59, 999))).toBe("23:59");
    expect(resultTimeText(Date.UTC(2020, 7, 15, 0, 0, 0))).toBe("00:00");
  });

  it("D3-NBP-001 OQ-2440 the time of a result is the local time of the host, also in a zone with a half hour", () => {
    vi.stubEnv("TZ", "Asia/Kolkata");
    expect(resultTimeText(Date.UTC(2020, 7, 14, 16, 8, 45))).toBe("21:38");
  });

  it("D3-NBP-002 the time before the first result is 00:00", () => {
    expect(NIBP_NO_RESULT_TIME).toBe("00:00");
  });
});
