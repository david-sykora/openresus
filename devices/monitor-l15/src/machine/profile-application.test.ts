import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "@openresus/protocol";

import { IMMEDIATE_SETUP_PATHS } from "../immediate-setup.js";
import { factoryProfile } from "../setup-profile.js";
import {
  holdOnToPowerOff,
  powerOn,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";

import type { SetupProfile } from "../setup-profile.js";

const NEXT_PROFILE_ID = SetupProfileIdSchema.parse("als-training");

function incoming(): SetupProfile {
  return {
    ...factoryProfile,
    general: { ...factoryProfile.general, clockMode: "elapsed", language: "cs" },
    monitoring: {
      ...factoryProfile.monitoring,
      channel2: "spo2",
      channel3: "co2",
      co2Units: "kPa",
      temperatureUnit: "fahrenheit",
    },
    alarms: { ...factoryProfile.alarms, alarmVolume: 9 },
    manual: { ...factoryProfile.manual, padsDefaultEnergyJ: 150 },
  };
}

describe("immediate setup fields", () => {
  it("L15-SET-001 applies only the immediate fields while the device is on", () => {
    const harness = startMachine();
    powerOn(harness);
    const profile = incoming();
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile });
    const { context } = snapshotOf(harness);
    expect(context.setup.general.clockMode).toBe("elapsed");
    expect(context.setup.monitoring.channel2).toBe("spo2");
    expect(context.setup.monitoring.channel3).toBe("co2");
    expect(context.setup.monitoring.co2Units).toBe("kPa");
    expect(context.setup.monitoring.temperatureUnit).toBe("fahrenheit");
    expect(context.setup.alarms.alarmVolume).toBe(9);
    expect(context.settings.channel2).toBe("spo2");
    expect(context.settings.channel3).toBe("co2");
    expect(context.alarmVolume).toBe(9);
    expect(context.setup.general.language).toBe("en");
    expect(context.setup.manual.padsDefaultEnergyJ).toBe(200);
    expect(context.language).toBe("en");
    expect(context.setupProfileId).not.toBe(NEXT_PROFILE_ID);
    expect(context.pendingSetup).toBe(profile);
    expect(IMMEDIATE_SETUP_PATHS).toEqual([
      "alarms.alarmVolume",
      "general.clockMode",
      "monitoring.channel2",
      "monitoring.channel3",
      "monitoring.co2Units",
      "monitoring.temperatureUnit",
    ]);
  });

  it("L15-SET-001 leaves the live fields unchanged while the device is off", () => {
    const harness = startMachine();
    const profile = incoming();
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile });
    const { context } = snapshotOf(harness);
    expect(context.alarmVolume).toBe(factoryProfile.alarms.alarmVolume);
    expect(context.setup.general.clockMode).toBe("realTime");
    expect(context.settings.channel2).toBe(factoryProfile.monitoring.channel2);
    expect(context.pendingSetup).toBe(profile);
  });

  it("L15-SET-001 leaves the live fields unchanged during the boot sequence", () => {
    const harness = startMachine();
    tapOn(harness);
    expect(snapshotOf(harness).context.mode).toBeUndefined();
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: incoming() });
    expect(snapshotOf(harness).context.alarmVolume).toBe(factoryProfile.alarms.alarmVolume);
    expect(snapshotOf(harness).context.setup.general.clockMode).toBe("realTime");
  });

  it("L15-SET-001 replaces the pending profile when another one arrives", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile: incoming() });
    const later = { ...incoming(), alarms: { ...incoming().alarms, alarmVolume: 3 } };
    const laterId = SetupProfileIdSchema.parse("aed-training");
    send(harness, { type: "setup.changed", profileId: laterId, profile: later });
    const { context } = snapshotOf(harness);
    expect(context.pendingSetup).toBe(later);
    expect(context.pendingSetupProfileId).toBe(laterId);
    expect(context.alarmVolume).toBe(3);
  });

  it("OQ-320 keeps a profile chosen while off pending across a short power cycle", () => {
    const harness = startMachine();
    powerOn(harness);
    holdOnToPowerOff(harness);
    const profile = incoming();
    send(harness, { type: "setup.changed", profileId: NEXT_PROFILE_ID, profile });
    tapOn(harness);
    const { context } = snapshotOf(harness);
    expect(context.setup.manual.padsDefaultEnergyJ).toBe(200);
    expect(context.pendingSetup).toBe(profile);
    expect(context.pendingSetupProfileId).toBe(NEXT_PROFILE_ID);
    expect(context.setupProfileId).not.toBe(NEXT_PROFILE_ID);
  });
});
