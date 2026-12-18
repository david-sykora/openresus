import { describe, expect, it } from "vitest";

import { BLANK_LINE } from "../menus/softkey-label.js";
import {
  BOOT_MS,
  SHORT_BOOT_MS,
  click,
  dialPress,
  effectsOfType,
  inState,
  lineKeys,
  profileWith,
  rotate,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { TEST_HOOKS } from "./hooks.test-support.js";
import { ledsOf } from "./selectors/leds.js";
import { screenOf } from "./selectors/screen.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { Harness } from "./harness.test-support.js";
import type { StartupPhase } from "./selectors/screen.js";

/** The start-up phase at `t0 + ms`, after advancing the fake clock to it. */
function phaseAt(harness: Harness, ms: number): StartupPhase | undefined {
  harness.clock.advanceTo(ms);
  return screenOf(snapshotOf(harness)).startup;
}

/** Asserts that a phase starts exactly at `ms`: not one millisecond earlier, but at `ms`. */
function expectPhaseStartsAt(harness: Harness, phase: StartupPhase, ms: number): void {
  expect(phaseAt(harness, ms - 1)).not.toBe(phase);
  expect(phaseAt(harness, ms)).toBe(phase);
}

describe("the start-up sequence after the On/Off key", () => {
  it("C3-PWR-010 PW05 PW06 PW07 PW09 PW10 shows the screens at +3.0, +3.4, +7.6 and +11.7 s and completes at +21.1 s", () => {
    const harness = startMachine();
    click(harness, "on");
    expect(screenOf(snapshotOf(harness))).toMatchObject({ name: "dark", startup: "dark" });
    expectPhaseStartsAt(harness, "jogLight", 3000);
    expectPhaseStartsAt(harness, "splash", 3400);
    expectPhaseStartsAt(harness, "blank", 7600);
    expectPhaseStartsAt(harness, "softkeyLine", 11_700);
    expect(screenOf(snapshotOf(harness)).name).toBe("drawing");
    harness.clock.advanceTo(21_099);
    expect(inState(harness, "booting")).toBe(true);
    harness.clock.advanceTo(21_100);
    expect(inState(harness, "on")).toBe(true);
    expect(screenOf(snapshotOf(harness)).name).toBe("home");
  });

  it("C3-PWR-010 PW09 draws the softkey line, curve area, parameter area and status line in order at +12.2 to +20.9 s", () => {
    const harness = startMachine();
    click(harness, "on");
    expectPhaseStartsAt(harness, "softkeyLabels", 12_200);
    expectPhaseStartsAt(harness, "curveArea", 14_700);
    expectPhaseStartsAt(harness, "curveLabels", 15_500);
    expectPhaseStartsAt(harness, "parameterArea", 19_700);
    expectPhaseStartsAt(harness, "statusLine", 20_900);
  });

  it("C3-PWR-010 PW08 shows the labels of the start mode only from +12.2 s", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    click(harness, "on");
    harness.clock.advanceTo(12_199);
    expect(softkeyLineOf(snapshotOf(harness))).toEqual({ owner: "start-up", labels: BLANK_LINE });
    harness.clock.advanceTo(12_200);
    const line = softkeyLineOf(snapshotOf(harness));
    expect(line.owner).toBe("start-up");
    expect(line.labels[0]?.kind).toBe("text");
  });

  it("C3-PWR-010 PW04 times the operating LED: lit 0.2 s at +0.8 s, dark 1.0 s, steady from +2.0 s (OQ-566)", () => {
    const harness = startMachine();
    click(harness, "on");
    const operatingAt = (ms: number): string => {
      harness.clock.advanceTo(ms);
      return ledsOf(snapshotOf(harness)).operating;
    };
    expect(operatingAt(799)).toBe("off");
    expect(operatingAt(800)).toBe("lit");
    expect(operatingAt(999)).toBe("lit");
    expect(operatingAt(1000)).toBe("off");
    expect(operatingAt(1999)).toBe("off");
    expect(operatingAt(2000)).toBe("lit");
    expect(operatingAt(BOOT_MS)).toBe("lit");
  });

  it("C3-PWR-010 C3-PWR-063 PW05 PW47 lights the jog-dial light for 0.6 s from +3.0 s and never otherwise", () => {
    const harness = startMachine();
    click(harness, "on");
    const jogAt = (ms: number): string => {
      harness.clock.advanceTo(ms);
      return ledsOf(snapshotOf(harness)).jogdial;
    };
    expect(jogAt(2999)).toBe("off");
    expect(jogAt(3000)).toBe("lit");
    expect(jogAt(3599)).toBe("lit");
    expect(jogAt(3600)).toBe("off");
    expect(jogAt(BOOT_MS)).toBe("off");
  });

  it("C3-PWR-011 shows the splash with the monitor mode line after the On/Off key", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceTo(3400);
    expect(screenOf(snapshotOf(harness))).toEqual({
      name: "splash",
      startup: "splash",
      splashModeKey: "device.monitorC3.msg.splashMonitorMode",
      textKeys: [
        "device.monitorC3.msg.splashStartingSystem",
        "device.monitorC3.msg.splashMonitorMode",
        "device.monitorC3.msg.splashSelfTest",
      ],
    });
  });

  it("C3-PWR-011 C3-PWR-014 keeps the splash and the blank screen independent of the palette (OQ-575)", () => {
    const harness = startMachine({ setup: profileWith({ display: { colours: "default" } }) });
    click(harness, "on");
    harness.clock.advanceTo(3400);
    expect(screenOf(snapshotOf(harness)).name).toBe("splash");
    harness.clock.advanceTo(7600);
    expect(screenOf(snapshotOf(harness)).name).toBe("blank");
  });
});

describe("the shortened start-up after the AED or Manual key", () => {
  it("C3-PWR-010 PW08 skips the blank screen: drawing from +7.6 s and complete at +17.0 s (OQ-541)", () => {
    const harness = startMachine();
    click(harness, "aed");
    expectPhaseStartsAt(harness, "splash", 3400);
    expectPhaseStartsAt(harness, "softkeyLine", 7600);
    expectPhaseStartsAt(harness, "softkeyLabels", 8100);
    expectPhaseStartsAt(harness, "curveArea", 10_600);
    expectPhaseStartsAt(harness, "curveLabels", 11_400);
    expectPhaseStartsAt(harness, "parameterArea", 15_600);
    expectPhaseStartsAt(harness, "statusLine", 16_800);
    harness.clock.advanceTo(SHORT_BOOT_MS - 1);
    expect(inState(harness, "booting")).toBe(true);
    harness.clock.advanceTo(SHORT_BOOT_MS);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-010 C3-CTL-056 keeps the LED order of the full start-up", () => {
    const harness = startMachine();
    click(harness, "manual");
    harness.clock.advanceTo(800);
    expect(ledsOf(snapshotOf(harness)).operating).toBe("lit");
    harness.clock.advanceTo(1000);
    expect(ledsOf(snapshotOf(harness)).operating).toBe("off");
    harness.clock.advanceTo(3000);
    expect(ledsOf(snapshotOf(harness)).jogdial).toBe("lit");
  });

  it("C3-PWR-011 names the start mode on the second line of the splash (OQ-542)", () => {
    for (const [key, splashModeKey] of [
      ["aed", "device.monitorC3.msg.splashAedMode"],
      ["manual", "device.monitorC3.msg.splashManualMode"],
    ] as const) {
      const harness = startMachine();
      click(harness, key);
      harness.clock.advanceTo(3400);
      expect(screenOf(snapshotOf(harness)).splashModeKey).toBe(splashModeKey);
    }
  });

  it("C3-PWR-019 completes under the technical-data limits of 30 s for AED and 25 s for manual mode", () => {
    expect(SHORT_BOOT_MS).toBeLessThan(25_000);
    expect(BOOT_MS).toBeLessThan(30_000);
  });
});

describe("the self-test", () => {
  it("C3-PWR-015 PW10 shows no message after a passed self-test", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceTo(BOOT_MS);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("C3-PWR-014 C3-PWR-016 PW11 shows Selftest failed from the complete home screen until switch-off (OQ-574)", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { selfTestResult: "fail" } }),
    });
    click(harness, "on");
    harness.clock.advanceTo(BOOT_MS - 1);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    harness.clock.advanceTo(BOOT_MS);
    expect(snapshotOf(harness).context.messages.technical.map((entry) => entry.key)).toEqual([
      "selftestFailed",
    ]);
    harness.clock.advanceBy(600_000);
    expect(snapshotOf(harness).context.messages.technical).toHaveLength(1);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-016 keeps the simulated device fully usable after a failed self-test", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { selfTestResult: "fail" } }),
    });
    click(harness, "aed");
    harness.clock.advanceTo(SHORT_BOOT_MS);
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
    click(harness, "manual");
    expect(inState(harness, { on: { mode: "manual" } })).toBe(true);
  });

  it("C3-PWR-018 shows no software-version warning after the start-up", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceTo(BOOT_MS + 60_000);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("C3-PWR-091 starts normally when the jog dial is pressed during switch-on (OQ-562)", () => {
    const harness = startMachine();
    dialPress(harness);
    click(harness, "on");
    dialPress(harness);
    rotate(harness, 1);
    harness.clock.advanceTo(BOOT_MS);
    expect(inState(harness, "on")).toBe(true);
  });
});

describe("the start-up tone", () => {
  it("C3-PWR-017 C3-SND-005 PW10 SN07 plays tone-startup 1.4 s after the home screen is complete, at the device maximum", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceTo(BOOT_MS + 1399);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    harness.clock.advanceTo(BOOT_MS + 1400);
    expect(effectsOfType(harness, "playTone")).toEqual([
      { type: "playTone", id: "tone-startup", gain: 1 },
    ]);
  });

  it("C3-PWR-017 plays the tone 1.4 s after +17.0 s following the AED or Manual key", () => {
    const harness = startMachine();
    click(harness, "aed");
    harness.clock.advanceTo(SHORT_BOOT_MS + 1399);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    harness.clock.advanceTo(SHORT_BOOT_MS + 1400);
    expect(effectsOfType(harness, "playTone")).toHaveLength(1);
  });

  it("C3-SND-005 C3-SND-020 plays no sound during the start-up sequence and once per switch-on", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceTo(BOOT_MS - 1);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    expect(effectsOfType(harness, "playVoice")).toEqual([]);
    harness.clock.advanceTo(BOOT_MS + 60_000);
    expect(effectsOfType(harness, "playTone")).toHaveLength(1);
  });
});
