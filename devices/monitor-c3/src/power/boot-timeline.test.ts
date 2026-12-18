import { describe, expect, it } from "vitest";

import {
  BLANK_MS,
  DARK_MS,
  FULL_BOOT_MS,
  JOG_LIGHT_OFF_MS,
  JOG_LIGHT_ON_MS,
  JOG_LIGHT_SCREEN_MS,
  OPERATING_LED_OFF_MS,
  OPERATING_LED_ON_MS,
  OPERATING_LED_STEADY_MS,
  SPLASH_MS,
} from "./boot-timeline.js";

describe("start-up timeline", () => {
  it("C3-PWR-010 reaches the splash at +3.4 s, the blank screen at +7.6 s and the drawing at +11.7 s", () => {
    expect(DARK_MS + JOG_LIGHT_SCREEN_MS).toBe(3400);
    expect(DARK_MS + JOG_LIGHT_SCREEN_MS + SPLASH_MS).toBe(7600);
    expect(DARK_MS + JOG_LIGHT_SCREEN_MS + SPLASH_MS + BLANK_MS).toBe(11_700);
  });

  it("C3-PWR-010 completes the home screen at +21.1 s after the On/Off key and +17.0 s after AED or Manual", () => {
    expect(FULL_BOOT_MS).toBe(21_100);
    // The AED or Manual key skips the blank phase, so every later phase is 4.1 s earlier.
    expect(FULL_BOOT_MS - BLANK_MS).toBe(17_000);
  });

  it("C3-PWR-010 times the operating LED pattern and the 0.6 s jog-dial light", () => {
    expect([OPERATING_LED_ON_MS, OPERATING_LED_OFF_MS, OPERATING_LED_STEADY_MS]).toEqual([
      800, 1000, 2000,
    ]);
    expect(JOG_LIGHT_ON_MS).toBe(3000);
    expect(JOG_LIGHT_OFF_MS - JOG_LIGHT_ON_MS).toBe(600);
  });
});
