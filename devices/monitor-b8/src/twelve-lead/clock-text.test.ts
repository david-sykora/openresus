import { describe, expect, it } from "vitest";

import { clockTextOf, dateTextOf } from "./clock-text.js";

describe("MonitorB8 12-lead clock text (B8-L12-023)", () => {
  it("B8-L12-023 shows the local time of day as HH:MM:SS with two digits each", () => {
    expect(clockTextOf(0)).toBe("00:00:00");
    expect(clockTextOf(59_999)).toBe("00:00:59");
    expect(clockTextOf(61_000)).toBe("00:01:01");
    expect(clockTextOf(3_723_500)).toBe("01:02:03");
  });

  it("B8-L12-023 wraps at the end of the day and treats a time before 0 as the day before, like the clock of the information area", () => {
    expect(clockTextOf(86_399_999)).toBe("23:59:59");
    expect(clockTextOf(86_400_000)).toBe("00:00:00");
    expect(clockTextOf(-1000)).toBe("23:59:59");
  });

  it("B8-L12-023 OQ-1491 gives the date as YYYY-MM-DD and changes it at midnight", () => {
    const midnight = Date.UTC(2026, 11, 18);
    expect(dateTextOf(midnight - 1)).toBe("2026-12-17");
    expect(dateTextOf(midnight)).toBe("2026-12-18");
  });
});
