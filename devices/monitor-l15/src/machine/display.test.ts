import { describe, expect, it } from "vitest";

import { selectDisplayMode } from "./display.js";
import {
  BOOT_MS,
  holdOnToPowerOff,
  powerOn,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";

describe("display region", () => {
  it("L15-SCR-006 starts in full colour at every power on", () => {
    const harness = startMachine();
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
    powerOn(harness);
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
  });

  it("L15-SCR-006 DS01 toggles to high contrast and DS02 back to full colour", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.brightness" });
    expect(selectDisplayMode(snapshotOf(harness))).toBe("highContrast");
    send(harness, { type: "press.brightness" });
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
  });

  it("L15-CTL-036 changes only the display mode and works with a menu open", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.options" });
    const before = snapshotOf(harness).context;
    send(harness, { type: "press.brightness" });
    const after = snapshotOf(harness);
    expect(selectDisplayMode(after)).toBe("highContrast");
    expect(after.context).toEqual(before);
  });

  it("L15-SCR-006 ignores the key during the self-test and while off", () => {
    const harness = startMachine();
    send(harness, { type: "press.brightness" });
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
    tapOn(harness);
    send(harness, { type: "press.brightness" });
    harness.clock.advanceBy(BOOT_MS);
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
  });

  it("OQ-189 L15-SCR-006 starts in full colour again after the device was off", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.brightness" });
    holdOnToPowerOff(harness);
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
    powerOn(harness);
    expect(selectDisplayMode(snapshotOf(harness))).toBe("fullColour");
  });
});

describe("elapsed time since power on", () => {
  it("L15-SCR-011 records the clock time of the power on and clears it at power off", () => {
    const harness = startMachine();
    expect(snapshotOf(harness).context.poweredOnAtMs).toBeUndefined();
    harness.clock.advanceBy(5000);
    tapOn(harness);
    expect(snapshotOf(harness).context.poweredOnAtMs).toBe(5000);
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).context.poweredOnAtMs).toBe(5000);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).context.poweredOnAtMs).toBeUndefined();
  });
});
