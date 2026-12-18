import { describe, expect, it } from "vitest";

import { keepsSettings } from "./retention.js";
import {
  BOOT_MS,
  CLOSING_MS,
  COUNTDOWN_START,
  COUNTDOWN_STEP_MS,
  DEPLETED_OFF_MS,
  LAMP_PHASE_MS,
  RETENTION_LIMIT_MS,
  SERVICE_FLASH_HALF_MS,
} from "./timeline.js";

describe("MonitorD3 retention after a loss of power", () => {
  it("D3-PWR-034 a restart 59.999 s after the loss keeps the settings, 60.000 s does not", () => {
    expect(keepsSettings(1000, 1000 + 59_999)).toBe(true);
    expect(keepsSettings(1000, 1000 + 60_000)).toBe(false);
    expect(keepsSettings(1000, 1000 + 60_001)).toBe(false);
  });

  it("D3-PWR-034 a restart at the instant of the loss keeps the settings", () => {
    expect(keepsSettings(5000, 5000)).toBe(true);
    expect(RETENTION_LIMIT_MS).toBe(60_000);
  });
});

describe("MonitorD3 timeline", () => {
  it("D3-PWR-010 D3-PWR-012 D3-PWR-020 D3-PWR-023 D3-PWR-047 the timers of 03 are 2.0 s, 1.0 s twice, ten steps of 1 s, 2.5 s and 180 s", () => {
    expect(BOOT_MS).toBe(2000);
    expect(LAMP_PHASE_MS).toBe(1000);
    expect(COUNTDOWN_STEP_MS).toBe(1000);
    expect(COUNTDOWN_START).toBe(10);
    expect(CLOSING_MS).toBe(2500);
    expect(DEPLETED_OFF_MS).toBe(180_000);
  });

  it("D3-PWR-062 ledService is red 0.5 s and unlit 0.5 s", () => {
    expect(SERVICE_FLASH_HALF_MS).toBe(500);
  });
});
