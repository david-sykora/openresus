import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "@openresus/protocol";

import { aedTrainingProfile } from "../setup-profiles.js";
import { aedMachine } from "./aed-rig.test-support.js";
import {
  BOOT_MS,
  START_EPOCH_MS,
  holdOnToPowerOff,
  messageKeys,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";
import { monitorL15Machine } from "./monitor-l15-machine.js";

import type { SetupProfile } from "../setup-profile.js";

const NEXT_PROFILE_ID = SetupProfileIdSchema.parse("aed-training");

const ECG_ADVISORY_PROFILE: SetupProfile = {
  ...aedTrainingProfile,
  monitoring: { ...aedTrainingProfile.monitoring, channel1Default: "II" },
};

describe("boot sequence", () => {
  it("L15-PWR-001 TOP01 TOP02 starts the boot sequence on ON and reports the power change", () => {
    const harness = startMachine();
    expect(snapshotOf(harness).value).toBe("off");
    harness.clock.advanceBy(500);
    send(harness, { type: "press.on" });
    expect(snapshotOf(harness).matches({ booting: "whiteFrame" })).toBe(true);
    expect(snapshotOf(harness).context.lampTest).toBe(true);
    expect(harness.actions).toEqual([{ type: "powerChanged", on: true, at: 500 }]);
  });

  it("L15-PWR-001 TOP03 TOP04 TOP06 times the white frame, splash and header frame", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(99);
    expect(snapshotOf(harness).matches({ booting: "whiteFrame" })).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches({ booting: "splash" })).toBe(true);
    harness.clock.advanceBy(6899);
    expect(snapshotOf(harness).matches({ booting: "splash" })).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches({ booting: "headers" })).toBe(true);
    harness.clock.advanceBy(999);
    expect(snapshotOf(harness).matches({ booting: "headers" })).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });

  it("L15-PWR-011 TOP06 takes 8 s from ON to the home screen", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });

  it("L15-PWR-001 TOP05 ends the key LED test after 1.1 s", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(1099);
    expect(snapshotOf(harness).context.lampTest).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).context.lampTest).toBe(false);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
  });

  it("L15-PWR-001 L15-SND-009 TOP06 plays the power-on tone once, when the status bar appears", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(harness.tones).toEqual([]);
    harness.clock.advanceBy(1);
    expect(harness.tones).toEqual(["tone-power-on"]);
    harness.clock.advanceBy(60_000);
    expect(harness.tones).toEqual(["tone-power-on"]);
  });

  it("L15-PWR-011 TOP08 ignores every control except ON during the self-test", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(3000);
    send(harness, { type: "press.options" });
    send(harness, { type: "press.charge" });
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.press" });
    expect(snapshotOf(harness).matches({ booting: "splash" })).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });
});

describe("self-test and start mode", () => {
  it("L15-PWR-007 TOP06 shows Self Test Passed for 3 s", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(messageKeys(harness)).toEqual(["selfTestPassed"]);
    harness.clock.advanceBy(2999);
    expect(messageKeys(harness)).toEqual(["selfTestPassed"]);
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-PWR-007 L15-SET-132 TOP07 shows Self Test Failed, lights the service LED and stays usable", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { selfTestResult: "fail" } }),
    });
    powerOn(harness);
    expect(messageKeys(harness)).toEqual(["selfTestFailed"]);
    expect(snapshotOf(harness).context.selfTestFailed).toBe(true);
    harness.clock.advanceBy(3_600_000);
    expect(messageKeys(harness)).toEqual(["selfTestFailed"]);
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(snapshotOf(harness).context.outline).toBe("channel1");
    expect(harness.tones).toEqual(["tone-power-on"]);
  });

  it("L15-PWR-008 TOP06 starts the module clocks at the end of the boot sequence", () => {
    const harness = startMachine();
    tapOn(harness);
    expect(snapshotOf(harness).context.modules.spo2AtMs).toBeUndefined();
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).context.modules).toEqual({
      spo2AtMs: BOOT_MS + 20_000,
      nibpAtMs: BOOT_MS + 3000,
      co2AtMs: undefined,
    });
  });

  it("L15-PWR-010 TOP06 starts in Manual mode when manual access is manualDirect", () => {
    const harness = startMachine();
    tapOn(harness);
    expect(snapshotOf(harness).context.mode).toBeUndefined();
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).context.mode).toBe("manual");
  });

  it("L15-PWR-010 TOP06 starts in AED mode for an aed access value with channel 1 on paddles", () => {
    const harness = startMachine({ setup: aedTrainingProfile });
    powerOn(harness);
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });

  it("L15-PWR-010 TOP06 starts in advisory monitoring for an aed access value with an ECG lead", () => {
    const harness = startMachine({ setup: ECG_ADVISORY_PROFILE });
    powerOn(harness);
    expect(snapshotOf(harness).context.mode).toBe("advisory");
  });
});

describe("turning off", () => {
  it("L15-PWR-002 TOP10 TOP11 turns off after ON is held for exactly 2 s", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(1999);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(harness.actions.at(-1)).toEqual({
      type: "powerChanged",
      on: false,
      at: BOOT_MS + 2000,
    });
  });

  it("L15-PWR-002 TOP10 does nothing for a press shorter than 2 s", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(1999);
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(harness.actions).toHaveLength(1);
  });

  it("L15-PWR-012 TOP09 turns off when ON is held for 2 s during the self-test", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(2000);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(1999);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(snapshotOf(harness).context.lampTest).toBe(false);
    expect(harness.actions.at(-1)).toEqual({ type: "powerChanged", on: false, at: 4000 });
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("L15-PWR-012 TOP09 keeps booting when ON is released before 2 s during the self-test", () => {
    const harness = startMachine();
    tapOn(harness);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(1999);
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(10);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
  });

  it("L15-PWR-006 TOP11 closes menus and clears messages and timers when the device goes off", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.options" });
    expect(snapshotOf(harness).context.menu?.id).toBe("options");
    expect(messageKeys(harness)).toEqual(["selfTestPassed"]);
    holdOnToPowerOff(harness);
    const { context } = snapshotOf(harness);
    expect(context.menu).toBeUndefined();
    expect(context.outline).toBeUndefined();
    expect(context.messages.active).toEqual([]);
    expect(context.mode).toBeUndefined();
    expect(context.modules.spo2AtMs).toBeUndefined();
  });

  it("L15-PWR-006 TOP11 ends a voice prompt that is running or still due when the device goes off", () => {
    const harness = aedMachine();
    expect(harness.voices).toContain("voice-push-analyze");
    const stopped: string[] = [];
    harness.actor.on("stopVoice", (effect) => stopped.push(effect.type));
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(stopped).toEqual(["stopVoice"]);
  });

  it("L15-PWR-003 X01 TOP10 refuses to turn off while the pacer is on (guard provided)", () => {
    const machine = monitorL15Machine.provide({ guards: { pacerOn: () => true } });
    const harness = startMachine({ machine });
    powerOn(harness);
    harness.clock.advanceBy(3000);
    harness.tones.length = 0;
    send(harness, { type: "press.on" });
    expect(harness.tones).toEqual(["tone-alert"]);
    expect(messageKeys(harness)).toEqual(["pacingInProgress"]);
    harness.clock.advanceBy(2999);
    expect(messageKeys(harness)).toEqual(["pacingInProgress"]);
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).toEqual([]);
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });

  it("L15-PWR-003 X01 TOP11 keeps the device on when the 2 s hold ends while the pacer turned on", () => {
    let pacing = false;
    const machine = monitorL15Machine.provide({ guards: { pacerOn: () => pacing } });
    const harness = startMachine({ machine });
    powerOn(harness);
    send(harness, { type: "press.on" });
    pacing = true;
    harness.tones.length = 0;
    harness.clock.advanceBy(2000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(harness.tones).toEqual(["tone-alert"]);
  });
});

describe("the 30 s rule", () => {
  it("L15-PWR-005 TOP02 starts a new record at the first power on", () => {
    const harness = startMachine();
    tapOn(harness);
    expect(snapshotOf(harness).context.recordId).toBe("101126161400");
    expect(snapshotOf(harness).context.offSince).toBeUndefined();
  });

  it("L15-PWR-004 TOP01 resumes the record, settings and shock counter after 29.999 s off", () => {
    const harness = startMachine();
    powerOn(harness);
    const record = snapshotOf(harness).context.recordId;
    send(harness, { type: "therapy.shockCount", count: 3 });
    const changed = { energyJ: 150, channel1: "III", channel2: "spo2", channel3: "co2" } as const;
    send(harness, { type: "settings.update", settings: changed });
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(29_999);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    expect(context.recordId).toBe(record);
    expect(context.shockCount).toBe(3);
    expect(context.settings).toEqual(changed);
  });

  it("L15-PWR-005 TOP02 starts afresh after 30 s off: profile settings, counter 0, new record", () => {
    const harness = startMachine();
    powerOn(harness);
    const record = snapshotOf(harness).context.recordId;
    send(harness, { type: "therapy.shockCount", count: 3 });
    send(harness, {
      type: "settings.update",
      settings: { energyJ: 150, channel1: "III", channel2: "spo2", channel3: "co2" },
    });
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(30_000);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(context.recordId).not.toBe(record);
    expect(context.recordId).toBe("101126161440");
    expect(context.shockCount).toBe(0);
    expect(context.settings).toEqual({
      energyJ: 200,
      channel1: "II",
      channel2: "none",
      channel3: "none",
    });
  });

  it("L15-PWR-005 TOP02 names the record after the power-on date and time as MMDDYYhhmmss", () => {
    const harness = startMachine();
    harness.clock.advanceBy(3_723_000);
    tapOn(harness);
    const elapsed = new Date(START_EPOCH_MS + 3_723_000);
    expect(elapsed.toISOString()).toBe("2026-10-11T17:16:03.000Z");
    expect(snapshotOf(harness).context.recordId).toBe("101126171603");
  });

  it("L15-PWR-004 TOP01 measures the time off from the moment the device went off", () => {
    const harness = startMachine();
    powerOn(harness);
    holdOnToPowerOff(harness);
    const offAt = snapshotOf(harness).context.offSince;
    expect(offAt).toBe(START_EPOCH_MS + BOOT_MS + 2000);
  });
});

describe("setup profile changes", () => {
  it("L15-SET-001 applies alarm volume at once while the device is on and keeps every other field", () => {
    const harness = startMachine();
    powerOn(harness);
    const next = profileWith({
      alarmVolume: 8,
      language: "cs",
      padsDefaultEnergyJ: 150,
      menuTimeoutS: 5,
    });
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: next });
    const { context } = snapshotOf(harness);
    expect(context.alarmVolume).toBe(8);
    expect(context.language).toBe("en");
    expect(context.setup.manual.padsDefaultEnergyJ).toBe(200);
    expect(context.setup.general.menuTimeoutS).toBe(30);
    expect(context.setup.alarms.alarmVolume).toBe(8);
    expect(context.pendingSetup).toBe(next);
    expect(context.pendingSetupProfileId).toBe(NEXT_PROFILE_ID);
    expect(context.setupProfileId).not.toBe(NEXT_PROFILE_ID);
  });

  it("L15-PWR-004 keeps a pending profile across a power on within 30 s", () => {
    const harness = startMachine();
    powerOn(harness);
    const next = profileWith({ menuTimeoutS: 5, padsDefaultEnergyJ: 150, language: "cs" });
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: next });
    holdOnToPowerOff(harness);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(context.setup.general.menuTimeoutS).toBe(30);
    expect(context.setup.manual.padsDefaultEnergyJ).toBe(200);
    expect(context.language).toBe("en");
    expect(context.pendingSetup).toBe(next);
    expect(context.pendingSetupProfileId).toBe(NEXT_PROFILE_ID);
  });

  it("L15-SET-001 L15-SET-071 takes the pending profile into force after 30 s off", () => {
    const harness = startMachine();
    powerOn(harness);
    holdOnToPowerOff(harness);
    const next = profileWith({ padsDefaultEnergyJ: 150, language: "cs", alarmVolume: 2 });
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: next });
    harness.clock.advanceBy(30_000);
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(context.setup).toBe(next);
    expect(context.settings.energyJ).toBe(150);
    expect(context.language).toBe("cs");
    expect(context.alarmVolume).toBe(2);
    expect(context.setupProfileId).toBe(NEXT_PROFILE_ID);
    expect(context.pendingSetupProfileId).toBeUndefined();
  });

  it("L15-SET-001 stores a profile chosen while the device is off until the first power on", () => {
    const harness = startMachine();
    const next = profileWith({ alarmVolume: 2 });
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: next });
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(snapshotOf(harness).context.alarmVolume).toBe(5);
    expect(snapshotOf(harness).context.pendingSetupProfileId).toBe(NEXT_PROFILE_ID);
    tapOn(harness);
    expect(snapshotOf(harness).context.setup.alarms.alarmVolume).toBe(2);
    expect(snapshotOf(harness).context.setupProfileId).toBe(NEXT_PROFILE_ID);
  });
});

describe("modes that are not simulated", () => {
  it("L15-PWR-040 TOP01 starts the device normally for the setup-mode key combination", () => {
    const harness = startMachine();
    send(harness, { type: "press.options" });
    send(harness, { type: "press.event" });
    expect(snapshotOf(harness).matches("off")).toBe(true);
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    send(harness, { type: "release.event" });
    send(harness, { type: "release.options" });
    expect(snapshotOf(harness).matches({ booting: "whiteFrame" })).toBe(true);
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });

  it("L15-PWR-041 TOP01 starts the device normally for a demo-mode key combination", () => {
    const harness = startMachine();
    send(harness, { type: "press.energyUp" });
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(BOOT_MS);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
  });

  it("L15-PWR-041 ignores every control without a function in the shell and plays no tone", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.tones.length = 0;
    const before = snapshotOf(harness).context.messages;
    for (const id of ["charge", "shock", "alarms", "event"] as const) {
      send(harness, { type: `press.${id}` });
      send(harness, { type: `release.${id}` });
    }
    expect(snapshotOf(harness).context.messages).toEqual(before);
    expect(harness.tones).toEqual([]);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });
});
