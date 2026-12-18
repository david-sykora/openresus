import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "@openresus/protocol";

import { factoryProfile } from "../setup-profile.js";
import { aedTrainingProfile, alsTrainingProfile } from "../setup-profiles.js";
import {
  BOOT_MS,
  START_EPOCH_MS,
  holdOnToPowerOff,
  messageKeys,
  profileWith,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { selectScreen } from "./screens.js";

import type { SetupProfile } from "../setup-profile.js";

const NEXT_PROFILE_ID = SetupProfileIdSchema.parse("als-training");
const OFF_LONG_MS = 30_000;

const INSTANT: SetupProfile = profileWith({ simulation: { startMode: "instant" } });
const REALISTIC: SetupProfile = profileWith({ simulation: { startMode: "realistic" } });

describe("instant start (L15-PWR-042)", () => {
  it("L15-PWR-042 enters on at once at ON: no lamp test, no boot frame, no self-test message", () => {
    const harness = startMachine({ setup: INSTANT });
    harness.clock.advanceBy(500);
    send(harness, { type: "press.on" });
    const { context } = snapshotOf(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(snapshotOf(harness).matches("booting")).toBe(false);
    expect(context.lampTest).toBe(false);
    expect(context.poweredOnAtMs).toBe(500);
    expect(messageKeys(harness)).toEqual([]);
    expect(harness.actions).toEqual([{ type: "powerChanged", on: true, at: 500 }]);
  });

  it("L15-PWR-042 plays tone-power-on once and lights the ON LED, without the key LED test", () => {
    const harness = startMachine({ setup: INSTANT });
    tapOn(harness);
    expect(harness.tones).toEqual(["tone-power-on"]);
    harness.clock.advanceBy(BOOT_MS);
    expect(harness.tones).toEqual(["tone-power-on"]);
    const leds = deriveLeds(snapshotOf(harness), harness.clock.now());
    expect(ledOf(leds, "on").lit).toBe(true);
  });

  it("L15-PWR-042 L15-PWR-010 starts in the mode of the profile: Manual with manualDirect, AED with paddles", () => {
    const manual = startMachine({ setup: INSTANT });
    tapOn(manual);
    expect(snapshotOf(manual).context.mode).toBe("manual");
    const aed = startMachine({
      setup: {
        ...INSTANT,
        manual: { ...INSTANT.manual, manualAccess: "aedConfirmOnce" },
        monitoring: { ...INSTANT.monitoring, channel1Default: "paddles" },
      },
    });
    tapOn(aed);
    expect(snapshotOf(aed).context.mode).toBe("aed");
  });

  it("L15-PWR-042 shows the home screen of the mode at 0 ms, where the realistic start needs 8000 ms", () => {
    const instant = startMachine({ setup: INSTANT });
    tapOn(instant);
    const realistic = startMachine({ setup: REALISTIC });
    tapOn(realistic);
    expect(snapshotOf(instant).matches("on")).toBe(true);
    expect(selectScreen(snapshotOf(instant))).not.toBe(selectScreen(snapshotOf(realistic)));
    realistic.clock.advanceBy(BOOT_MS - 1);
    expect(snapshotOf(realistic).matches("booting")).toBe(true);
    realistic.clock.advanceBy(1);
    expect(snapshotOf(realistic).matches("on")).toBe(true);
    expect(selectScreen(snapshotOf(realistic))).toBe(selectScreen(snapshotOf(instant)));
  });

  it("L15-PWR-042 ignores selfTestResult fail", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { startMode: "instant", selfTestResult: "fail" } }),
    });
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(context.selfTestFailed).toBe(false);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-PWR-042 starts the module clocks and the drain at the power-on, like the end of the boot", () => {
    const harness = startMachine({ setup: INSTANT });
    harness.clock.advanceBy(1000);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(context.lastDrainAtMs).toBe(1000);
    expect(context.modules.spo2AtMs).toBeGreaterThan(1000);
    expect(context.modules.nibpAtMs).toBeGreaterThan(1000);
  });

  it("L15-PWR-042 L15-PWR-005 takes the pending profile and starts afresh after 30 s off when that profile starts instantly", () => {
    const harness = startMachine({ setup: REALISTIC });
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS);
    holdOnToPowerOff(harness);
    send(harness, {
      type: "setup.changed",
      profileId: NEXT_PROFILE_ID,
      profile: profileWith({ simulation: { startMode: "instant" }, alarmVolume: 3 }),
    });
    harness.clock.advanceBy(OFF_LONG_MS);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(context.setupProfileId).toBe(NEXT_PROFILE_ID);
    expect(context.alarmVolume).toBe(3);
    expect(context.pendingSetupProfileId).toBeUndefined();
    expect(context.shockCount).toBe(0);
  });

  it("L15-PWR-042 L15-PWR-004 OQ-376 keeps a pending profile pending and the counter within 30 s when the profile in force starts instantly", () => {
    const harness = startMachine({ setup: INSTANT });
    tapOn(harness);
    const next = profileWith({ simulation: { startMode: "realistic" }, padsDefaultEnergyJ: 150 });
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: next });
    send(harness, { type: "therapy.shockCount", count: 2 });
    holdOnToPowerOff(harness);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(context.pendingSetup).toBe(next);
    expect(context.pendingSetupProfileId).toBe(NEXT_PROFILE_ID);
    expect(context.setup.manual.padsDefaultEnergyJ).toBe(200);
    expect(context.shockCount).toBe(2);
  });

  it("L15-PWR-042 OQ-376 boots realistically after 30 s off when the pending profile is realistic", () => {
    const harness = startMachine({ setup: INSTANT });
    tapOn(harness);
    holdOnToPowerOff(harness);
    send(harness, {
      type: "setup.changed",
      profileId: NEXT_PROFILE_ID,
      profile: REALISTIC,
    });
    harness.clock.advanceBy(OFF_LONG_MS);
    tapOn(harness);
    expect(snapshotOf(harness).matches({ booting: "whiteFrame" })).toBe(true);
  });

  it("L15-PWR-042 powers off with a 2 s hold of ON in the instant start like in any other", () => {
    const harness = startMachine({ setup: INSTANT });
    tapOn(harness);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    expect(snapshotOf(harness).context.offSince).toBe(START_EPOCH_MS + 2000);
  });

  it("L15-PWR-011 L15-PWR-001 keeps the realistic start: 8000 ms, the boot frames and the self-test message", () => {
    const harness = startMachine({ setup: factoryProfile });
    tapOn(harness);
    expect(factoryProfile.simulation.startMode).toBe("realistic");
    expect(snapshotOf(harness).matches({ booting: "whiteFrame" })).toBe(true);
    expect(snapshotOf(harness).context.lampTest).toBe(true);
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    expect(harness.tones).toEqual([]);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(harness.tones).toEqual(["tone-power-on"]);
    expect(messageKeys(harness)).toEqual(["selfTestPassed"]);
  });

  it("L15-PWR-042 starts the built-in als-training and aed-training profiles at once and the factory profile after 8000 ms", () => {
    for (const setup of [alsTrainingProfile, aedTrainingProfile]) {
      const harness = startMachine({ setup });
      tapOn(harness);
      expect(snapshotOf(harness).matches("on")).toBe(true);
    }
    const factory = startMachine();
    tapOn(factory);
    factory.clock.advanceBy(BOOT_MS - 1);
    expect(snapshotOf(factory).matches("booting")).toBe(true);
    factory.clock.advanceBy(1);
    expect(snapshotOf(factory).matches("on")).toBe(true);
  });
});
