import { describe, expect, it } from "vitest";

import { MONITOR_C3_SETUP_PROFILES, SetupProfileIdSchema } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import {
  BOOT_MS,
  SHORT_BOOT_MS,
  click,
  effectsOfType,
  inState,
  lineKeys,
  profileWith,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { ledsOf } from "./selectors/leds.js";
import { screenOf } from "./selectors/screen.js";

import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

const NEXT_PROFILE_ID = SetupProfileIdSchema.parse("als-training");
const INSTANT = profileWith({ simulation: { startMode: "instant" } });
const REALISTIC = profileWith({ simulation: { startMode: "realistic" } });

function toneIds(harness: Harness): readonly string[] {
  return effectsOfType(harness, "playTone").map((effect) => effect.id);
}

describe("instant start (C3-PWR-095)", () => {
  it.each([
    ["on", "monitoring"],
    ["aed", "aed"],
    ["manual", "manual"],
  ] as const)(
    "C3-PWR-095 enters on at once with the %s key, complete home screen, start mode %s",
    (key: KeyName, startMode) => {
      const harness = startMachine({ setup: INSTANT });
      harness.clock.advanceBy(700);
      click(harness, key);
      expect(inState(harness, "on")).toBe(true);
      expect(inState(harness, "booting")).toBe(false);
      expect(screenOf(snapshotOf(harness)).name).toBe("home");
      expect(snapshotOf(harness).context.startMode).toBe(startMode);
      expect(harness.actions).toEqual([{ type: "powerChanged", on: true, at: 700 }]);
    },
  );

  it("C3-PWR-095 lights the operating LED as in on and never the jog-dial light", () => {
    const harness = startMachine({ setup: INSTANT });
    click(harness, "on");
    expect(ledsOf(snapshotOf(harness))).toMatchObject({ operating: "lit", jogdial: "off" });
    harness.clock.advanceBy(BOOT_MS);
    expect(ledsOf(snapshotOf(harness))).toMatchObject({ operating: "lit", jogdial: "off" });
  });

  it("C3-PWR-095 plays tone-startup at once, exactly once, at the device maximum", () => {
    const harness = startMachine({ setup: INSTANT });
    click(harness, "on");
    expect(effectsOfType(harness, "playTone")).toEqual([
      { type: "playTone", id: "tone-startup", gain: 1 },
    ]);
    harness.clock.advanceBy(BOOT_MS + 60_000);
    expect(toneIds(harness)).toEqual(["tone-startup"]);
  });

  it("C3-PWR-095 never shows Selftest failed: selfTestResult fail has no effect", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { startMode: "instant", selfTestResult: "fail" } }),
    });
    click(harness, "on");
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    expect(lineKeys(harness)).toEqual([]);
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
  });

  it("C3-PWR-095 C3-PWR-021 still opens the code prompt for a Manual start with the code required", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { startMode: "instant" },
        access: { manualDefibCodeRequired: true },
      }),
    });
    click(harness, "manual");
    expect(inState(harness, "on")).toBe(true);
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
  });

  it("C3-PWR-095 takes the pending profile at the switch-on and starts instantly when that profile says so", () => {
    const harness = startMachine({ setup: REALISTIC });
    harness.actor.send({
      type: "setup.changed",
      profileId: NEXT_PROFILE_ID,
      profile: INSTANT,
    });
    click(harness, "on");
    expect(inState(harness, "on")).toBe(true);
    expect(snapshotOf(harness).context.setupProfileId).toBe(NEXT_PROFILE_ID);
    expect(snapshotOf(harness).context.pending).toBeUndefined();
  });

  it("C3-PWR-095 boots realistically when the pending profile is realistic although the one in force is instant", () => {
    const harness = startMachine({ setup: INSTANT });
    harness.actor.send({
      type: "setup.changed",
      profileId: NEXT_PROFILE_ID,
      profile: REALISTIC,
    });
    click(harness, "on");
    expect(inState(harness, "booting")).toBe(true);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
  });

  it("C3-PWR-010 C3-PWR-095 keeps the realistic start: 21 100 ms with On/Off, 17 000 ms with AED, the tone 1.4 s later", () => {
    const withOn = startMachine({ setup: REALISTIC });
    click(withOn, "on");
    withOn.clock.advanceTo(BOOT_MS - 1);
    expect(inState(withOn, "booting")).toBe(true);
    withOn.clock.advanceTo(BOOT_MS);
    expect(inState(withOn, "on")).toBe(true);
    const withAed = startMachine({ setup: REALISTIC });
    click(withAed, "aed");
    withAed.clock.advanceTo(SHORT_BOOT_MS - 1);
    expect(inState(withAed, "booting")).toBe(true);
    withAed.clock.advanceTo(SHORT_BOOT_MS);
    expect(inState(withAed, "on")).toBe(true);
    expect(toneIds(withAed)).toEqual([]);
    withAed.clock.advanceBy(1400);
    expect(toneIds(withAed)).toEqual(["tone-startup"]);
  });

  it("C3-PWR-095 stops with the 8 s hold of On/Off after an instant start like any switched-on device", () => {
    const harness = startMachine({ setup: INSTANT });
    click(harness, "on");
    harness.actor.send({ type: "press.on" });
    harness.clock.advanceBy(8000);
    expect(inState(harness, "off")).toBe(true);
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
  });

  it.each(["aed-training", "als-training"])(
    "C3-PWR-095 starts the built-in %s profile at once with each of the three keys and the factory profile as before",
    (id) => {
      const setup: MonitorC3SetupProfile | undefined = Object.entries(
        MONITOR_C3_SETUP_PROFILES,
      ).find(([name]) => name === id)?.[1];
      expect(setup).toBeDefined();
      for (const key of ["on", "aed", "manual"] as const) {
        const harness = startMachine({ ...(setup === undefined ? {} : { setup }) });
        click(harness, key);
        expect(inState(harness, "on"), key).toBe(true);
      }
      const factory = startMachine();
      click(factory, "on");
      expect(inState(factory, "booting")).toBe(true);
    },
  );
});
