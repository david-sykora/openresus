import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { createRig, withStartMode } from "./machine-rig.test-support.js";
import { profileWith, startMonitored, stopMonitoringRigs } from "./monitoring-rig.test-support.js";

afterEach(stopMonitoringRigs);

/** One setup field of 04, "Configuration": its value in the profile, another value, and how to put each into settings. */
interface FieldCase {
  readonly id: string;
  readonly field: string;
  readonly read: (profile: MonitorB8SetupProfile) => string | number | boolean;
  readonly profileValue: string | number | boolean;
  readonly otherValue: string | number | boolean;
  readonly withProfileValue: (profile: MonitorB8SetupProfile) => MonitorB8SetupProfile;
  readonly withOtherValue: (profile: MonitorB8SetupProfile) => MonitorB8SetupProfile;
}

const CASES: readonly FieldCase[] = [
  {
    id: "B8-SET-100",
    field: "ecg.ecg1Lead",
    read: (p) => p.ecg.ecg1Lead,
    profileValue: "aVR",
    otherValue: "III",
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, ecg1Lead: "aVR" } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, ecg1Lead: "III" } }),
  },
  {
    id: "B8-SET-101",
    field: "ecg.ecg2Lead",
    read: (p) => p.ecg.ecg2Lead,
    profileValue: "V4",
    otherValue: "aVF",
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, ecg2Lead: "V4" } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, ecg2Lead: "aVF" } }),
  },
  {
    id: "B8-SET-102",
    field: "ecg.ecg3Lead",
    read: (p) => p.ecg.ecg3Lead,
    profileValue: "III",
    otherValue: "V2",
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, ecg3Lead: "III" } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, ecg3Lead: "V2" } }),
  },
  {
    id: "B8-SET-103",
    field: "ecg.size",
    read: (p) => p.ecg.size,
    profileValue: "2x",
    otherValue: "0.5x",
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, size: "2x" } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, size: "0.5x" } }),
  },
  {
    id: "B8-SET-104",
    field: "ecg.hemoSweepSpeedMmPerS",
    read: (p) => p.ecg.hemoSweepSpeedMmPerS,
    profileValue: 50,
    otherValue: 12.5,
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, hemoSweepSpeedMmPerS: 50 } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, hemoSweepSpeedMmPerS: 12.5 } }),
  },
  {
    id: "B8-SET-105",
    field: "ecg.beatVolume",
    read: (p) => p.ecg.beatVolume,
    profileValue: 7,
    otherValue: 2,
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, beatVolume: 7 } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, beatVolume: 2 } }),
  },
  {
    id: "B8-SET-106",
    field: "ecg.beatSource",
    read: (p) => p.ecg.beatSource,
    profileValue: "ecg",
    otherValue: "pleth",
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, beatSource: "ecg" } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, beatSource: "pleth" } }),
  },
  {
    id: "B8-SET-107",
    field: "ecg.primaryHrSource",
    read: (p) => p.ecg.primaryHrSource,
    profileValue: "pleth",
    otherValue: "ecg",
    withProfileValue: (p) => ({ ...p, ecg: { ...p.ecg, primaryHrSource: "pleth" } }),
    withOtherValue: (p) => ({ ...p, ecg: { ...p.ecg, primaryHrSource: "ecg" } }),
  },
  {
    id: "B8-SET-110",
    field: "spo2.size",
    read: (p) => p.spo2.size,
    profileValue: "4x",
    otherValue: "8x",
    withProfileValue: (p) => ({ ...p, spo2: { ...p.spo2, size: "4x" } }),
    withOtherValue: (p) => ({ ...p, spo2: { ...p.spo2, size: "8x" } }),
  },
  {
    id: "B8-SET-111",
    field: "spo2.showPulseRate",
    read: (p) => p.spo2.showPulseRate,
    profileValue: false,
    otherValue: true,
    withProfileValue: (p) => ({ ...p, spo2: { ...p.spo2, showPulseRate: false } }),
    withOtherValue: (p) => ({ ...p, spo2: { ...p.spo2, showPulseRate: true } }),
  },
  {
    id: "B8-SET-112",
    field: "spo2.averagingS",
    read: (p) => p.spo2.averagingS,
    profileValue: 12,
    otherValue: 4,
    withProfileValue: (p) => ({ ...p, spo2: { ...p.spo2, averagingS: 12 } }),
    withOtherValue: (p) => ({ ...p, spo2: { ...p.spo2, averagingS: 4 } }),
  },
  {
    id: "B8-SET-113",
    field: "spo2.variableBeatToneSource",
    read: (p) => p.spo2.variableBeatToneSource,
    profileValue: "spo2",
    otherValue: "off",
    withProfileValue: (p) => ({ ...p, spo2: { ...p.spo2, variableBeatToneSource: "spo2" } }),
    withOtherValue: (p) => ({ ...p, spo2: { ...p.spo2, variableBeatToneSource: "off" } }),
  },
  {
    id: "B8-SET-130",
    field: "co2.scaleMaxMmHg",
    read: (p) => p.co2.scaleMaxMmHg,
    profileValue: 100,
    otherValue: 75,
    withProfileValue: (p) => ({ ...p, co2: { ...p.co2, scaleMaxMmHg: 100 } }),
    withOtherValue: (p) => ({ ...p, co2: { ...p.co2, scaleMaxMmHg: 75 } }),
  },
  {
    id: "B8-SET-131",
    field: "co2.sweepSpeedMmPerS",
    read: (p) => p.co2.sweepSpeedMmPerS,
    profileValue: 12.5,
    otherValue: 0.625,
    withProfileValue: (p) => ({ ...p, co2: { ...p.co2, sweepSpeedMmPerS: 12.5 } }),
    withOtherValue: (p) => ({ ...p, co2: { ...p.co2, sweepSpeedMmPerS: 0.625 } }),
  },
  {
    id: "B8-SET-140",
    field: "temperature.measurement",
    read: (p) => p.temperature.measurement,
    profileValue: false,
    otherValue: true,
    withProfileValue: (p) => ({ ...p, temperature: { ...p.temperature, measurement: false } }),
    withOtherValue: (p) => ({ ...p, temperature: { ...p.temperature, measurement: true } }),
  },
  {
    id: "B8-SET-141",
    field: "temperature.label",
    read: (p) => p.temperature.label,
    profileValue: "Rect",
    otherValue: "Eso",
    withProfileValue: (p) => ({ ...p, temperature: { ...p.temperature, label: "Rect" } }),
    withOtherValue: (p) => ({ ...p, temperature: { ...p.temperature, label: "Eso" } }),
  },
];

describe.each(CASES)("MonitorB8 setup profile: $field", (entry) => {
  const profile = (): MonitorB8SetupProfile =>
    withStartMode("instant", entry.withProfileValue(monitorB8FactoryProfile));

  it(`${entry.id} the profile value is the start value of the setting at the switch-on, with the button`, () => {
    const rig = startMonitored("none", profile());
    expect(entry.read(rig.snapshot().context.settings)).toBe(entry.profileValue);
    expect(entry.read(rig.snapshot().context.profile)).toBe(entry.profileValue);
  });

  it(`${entry.id} B8-PWR-050 a menu change lasts until the next switch-on with the button, which starts with the profile value again`, () => {
    const rig = startMonitored("none", profile());
    rig.send({
      type: "trainee.settingsChanged",
      settings: entry.withOtherValue(rig.snapshot().context.settings),
    });
    expect(entry.read(rig.snapshot().context.settings)).toBe(entry.otherValue);
    expect(entry.read(rig.snapshot().context.profile)).toBe(entry.profileValue);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(entry.read(rig.snapshot().context.settings)).toBe(entry.profileValue);
  });

  it(`${entry.id} B8-PWR-045 a mains loss of less than 15 min keeps the change, a longer one starts with the profile value`, () => {
    const rig = startMonitored("none", profile());
    rig.send({
      type: "trainee.settingsChanged",
      settings: entry.withOtherValue(rig.snapshot().context.settings),
    });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(14 * 60_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(entry.read(rig.snapshot().context.settings)).toBe(entry.otherValue);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(15 * 60_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(entry.read(rig.snapshot().context.settings)).toBe(entry.profileValue);
  });
});

describe("MonitorB8 setup profile: the profile of a device that starts", () => {
  it("B8-SET-105 the als-training profile starts with Beat Volume 5", () => {
    const rig = createRig({
      setup: withStartMode(
        "instant",
        profileWith({ ecg: { ...monitorB8FactoryProfile.ecg, beatVolume: 5 } }),
      ),
    });
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.settings.ecg.beatVolume).toBe(5);
    rig.stop();
  });
});
