import { afterEach, describe, expect, it } from "vitest";

import {
  MonitorD3StatusSchema,
  SetupProfileIdSchema,
  monitorD3AlsTrainingProfile,
  monitorD3FactoryProfile,
} from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createRig, withBattery, withMains, withSimulation } from "./machine-rig.test-support.js";
import {
  categoryOf,
  dateTimeTextOf,
  isPowered,
  languageOf,
  missionRuntimeMs,
  modeOf,
  paletteOf,
  statusOf,
} from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { AnyEventObject } from "xstate";

const rigs: MachineRig[] = [];

/** A device on a profile with mains on, switched on into the monitor mode; `settleMs` after the turn it is returned, the log cleared. */
function started(setup: MonitorD3SetupProfile, settleMs = 4000): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  rig.send({ type: "modeKnob.turn", position: "monitor" });
  rig.advance(settleMs);
  rig.log.length = 0;
  return rig;
}

/** The settings an event of the machine carries, as unknown data. */
function settingsOf(event: AnyEventObject): unknown {
  const settings: unknown = event["settings"];
  return settings;
}

/** A profile with another category, brightness and high-contrast setting. */
function withDisplay(
  category: "adult" | "pediatric",
  highContrast: boolean,
  brightness: number,
): MonitorD3SetupProfile {
  return {
    ...withMains(true),
    general: { ...monitorD3FactoryProfile.general, patientCategory: category },
    display: { ...monitorD3FactoryProfile.display, highContrast, brightness },
  };
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

describe("MonitorD3 patient category", () => {
  it.each([
    ["adult", "adult"],
    ["pediatric", "pediatric"],
  ] as const)(
    "D3-PWR-080 D3-SET-011 at every switch-on the category is general.patientCategory of the profile: %s",
    (setting, expected) => {
      const rig = started(withDisplay(setting, false, 8));
      expect(categoryOf(rig.snapshot())).toBe(expected);
    },
  );

  it("D3-PWR-080 there is no neonate: the profile's category is adult or pediatric only", () => {
    const values: readonly string[] = ["adult", "pediatric"];
    expect(values).toContain(monitorD3FactoryProfile.general.patientCategory);
    expect(values).toContain(monitorD3AlsTrainingProfile.general.patientCategory);
  });

  it.each(["monitor", "manual", "pacer", "aed"] as const)(
    "D3-PWR-081 D3-PWR-082 category.set changes the category in force at once in %s mode, with no device action and no sound request",
    (position) => {
      const rig = createRig({ setup: withMains(true) });
      rigs.push(rig);
      rig.send({ type: "modeKnob.turn", position });
      rig.advance(4000);
      rig.log.length = 0;
      rig.send({ type: "category.set", category: "pediatric" });
      expect(categoryOf(rig.snapshot())).toBe("pediatric");
      expect(rig.log).toEqual([]);
      rig.send({ type: "category.set", category: "adult" });
      expect(categoryOf(rig.snapshot())).toBe("adult");
      expect(rig.log).toEqual([]);
    },
  );

  it("D3-PWR-081 category.set goes through the one event that replaces the trainee settings: trainee.settingsChanged is raised with the new category", () => {
    const rig = started(withMains(true));
    rig.send({ type: "category.set", category: "pediatric" });
    expect(
      rig.events.filter((event) => event.type === "trainee.settingsChanged").map(settingsOf),
    ).toEqual([
      {
        category: "pediatric",
        highContrast: false,
        brightness: 8,
        keyVolume: 2,
        voiceVolume: "high",
        ecg: rig.snapshot().context.traineeSettings.ecg,
        spo2: rig.snapshot().context.traineeSettings.spo2,
        co2: rig.snapshot().context.traineeSettings.co2,
        alarms: rig.snapshot().context.traineeSettings.alarms,
        // D3-NBP-031: Initial Pressure returns to the factory value of the new category.
        nibp: { interval: "manual", initialPressureMmHg: 140 },
      },
    ]);
  });

  it("D3-PWR-081 the category is not editable while the device is off, starting or counting down", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    rig.send({ type: "category.set", category: "pediatric" });
    expect(categoryOf(rig.snapshot())).toBe("adult");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "category.set", category: "pediatric" });
    expect(categoryOf(rig.snapshot())).toBe("adult");
    rig.advance(4000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.send({ type: "category.set", category: "pediatric" });
    expect(categoryOf(rig.snapshot())).toBe("adult");
  });

  it("D3-PWR-083 the category stays across mode changes and a cancelled switch-off; confirming the category already in force changes nothing", () => {
    const rig = started(withMains(true));
    rig.send({ type: "category.set", category: "pediatric" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(5000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(categoryOf(rig.snapshot())).toBe("pediatric");
    const before = rig.snapshot();
    rig.send({ type: "category.set", category: "pediatric" });
    expect(rig.snapshot()).toBe(before);
  });
});

describe("MonitorD3 mission and trainee settings", () => {
  it("D3-PWR-090 every switch-on starts a new mission: the runtime starts at the turn and counts during the start-up too (the main screen first shows 00:02)", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    rig.advance(7000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(missionRuntimeMs(rig.snapshot(), rig.clock.now())).toBe(0);
    rig.advance(2000);
    expect(missionRuntimeMs(rig.snapshot(), rig.clock.now())).toBe(2000);
    rig.advance(30_000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    expect(rig.power()).toBe("off");
    rig.advance(1000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(missionRuntimeMs(rig.snapshot(), rig.clock.now())).toBe(0);
  });

  it("D3-PWR-090 a new mission takes the pending profile into force and resets the category and the trainee settings from it", () => {
    const rig = started(withDisplay("adult", false, 8));
    rig.send({ type: "category.set", category: "pediatric" });
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: { ...withDisplay("pediatric", true, 3), simulation: withMains(true).simulation },
    });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.profileId).toBe("als-training");
    expect(rig.snapshot().context.pending).toBeUndefined();
    expect(rig.snapshot().context.traineeSettings).toMatchObject({
      category: "pediatric",
      highContrast: true,
      brightness: 3,
      keyVolume: 2,
    });
  });

  it("D3-PWR-091 D3-SET-003 trainee settings apply at once and last until the device switches off; the profile is never written", () => {
    const rig = started(withMains(true));
    const profile = rig.snapshot().context.profile;
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        category: "pediatric",
        highContrast: true,
        brightness: 2,
        keyVolume: 2,
      },
    });
    expect(rig.snapshot().context.traineeSettings).toMatchObject({
      category: "pediatric",
      highContrast: true,
      brightness: 2,
      keyVolume: 2,
    });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(60_000);
    expect(rig.snapshot().context.traineeSettings.brightness).toBe(2);
    expect(rig.snapshot().context.profile).toBe(profile);
    expect(rig.snapshot().context.profile.display.brightness).toBe(8);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.traineeSettings).toMatchObject({
      category: "adult",
      highContrast: false,
      brightness: 8,
      keyVolume: 2,
    });
  });

  it("D3-PWR-091 trainee settings changed while the device is off or switching off do nothing: the carrier takes events only while on", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        category: "pediatric",
        highContrast: true,
        brightness: 1,
        keyVolume: 2,
      },
    });
    expect(rig.snapshot().context.traineeSettings.brightness).toBe(8);
  });

  it("D3-PWR-092 D3-SET-020 the palette at every switch-on is display.highContrast; a trainee toggle through the carrier lasts until switch-off", () => {
    const rig = started(withDisplay("adult", true, 8));
    expect(paletteOf(rig.snapshot())).toBe("highContrast");
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, highContrast: false },
    });
    expect(paletteOf(rig.snapshot())).toBe("fullColour");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(paletteOf(rig.snapshot())).toBe("highContrast");
  });

  it("D3-SET-021 display.brightness is held in the trainee settings at switch-on", () => {
    expect(
      started(withDisplay("adult", false, 3)).snapshot().context.traineeSettings.brightness,
    ).toBe(3);
    expect(
      started(withDisplay("adult", false, 10)).snapshot().context.traineeSettings.brightness,
    ).toBe(10);
  });

  it("D3-PWR-093 D3-SET-060 the date and time come from the injected wall clock and survive switch-off and loss of power", () => {
    const rig = createRig({
      setup: withBattery("absent", withMains(true)),
      wallStartMs: Date.UTC(2026, 0, 1, 12, 0, 0),
    });
    rigs.push(rig);
    const at = (): string => dateTimeTextOf(rig.snapshot(), rig.clock.now());
    expect(at()).toBe("2026-01-01 12:00:00");
    rig.advance(3_661_000);
    expect(at()).toBe("2026-01-01 13:01:01");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("noPower");
    rig.advance(1000);
    expect(at()).toBe("2026-01-01 13:01:06");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(86_400_000);
    expect(at()).toBe("2026-01-02 13:01:06");
  });
});

describe("MonitorD3 status", () => {
  it("D3-PWR-094 the status is powered from the switch-on turn until powerChanged off, which the closing phase sends at its start", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    const powered = (): boolean => isPowered(rig.snapshot());
    expect(powered()).toBe(false);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(powered()).toBe(true);
    rig.advance(4000);
    expect(powered()).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(powered()).toBe(true);
    rig.advance(9999);
    expect(powered()).toBe(true);
    rig.advance(1);
    expect(rig.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
    expect(powered()).toBe(false);
  });

  it("D3-PWR-094 the status always has the battery slot, mains and the profile in force and the pending one; the mode only while powered", () => {
    const rig = createRig({ setup: withBattery(64, withMains(true)) });
    rigs.push(rig);
    expect(statusOf(rig.snapshot())).toEqual({
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 64 },
      mains: true,
    });
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: monitorD3AlsTrainingProfile,
    });
    expect(statusOf(rig.snapshot())).toMatchObject({ pendingSetupProfileId: "als-training" });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(statusOf(rig.snapshot())).toMatchObject({
      powered: true,
      mode: "pacer",
      setupProfileId: "als-training",
    });
    expect(statusOf(rig.snapshot())).not.toHaveProperty("pendingSetupProfileId");
    rig.advance(4000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(statusOf(rig.snapshot())).toMatchObject({ powered: true, mode: "aed" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(modeOf(rig.snapshot())).toBeUndefined();
    expect(statusOf(rig.snapshot())).not.toHaveProperty("mode");
  });

  it("D3-PWR-094 every status the machine yields matches the status schema, in every power state", () => {
    const rig = createRig({ setup: withBattery(30, withMains(true)) });
    rigs.push(rig);
    const states: unknown[] = [statusOf(rig.snapshot())];
    for (const [position, ms] of [
      ["manual", 0],
      ["manual", 2000],
      ["off", 0],
      ["off", 10_000],
      ["off", 2500],
    ] as const) {
      rig.send({ type: "modeKnob.turn", position });
      rig.advance(ms);
      states.push(statusOf(rig.snapshot()));
    }
    for (const status of states) {
      expect(MonitorD3StatusSchema.safeParse(status).success).toBe(true);
    }
  });
});

describe("MonitorD3 setup profile: where it applies", () => {
  it("D3-SET-001 PW23 a profile applied in any state is pending until the next switch-on and the status names it; at the switch-on it comes into force", () => {
    const rig = started(withMains(true));
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: { ...monitorD3AlsTrainingProfile, simulation: withMains(true).simulation },
    });
    expect(rig.snapshot().context.profileId).toBe("factory");
    expect(statusOf(rig.snapshot())).toMatchObject({
      setupProfileId: "factory",
      pendingSetupProfileId: "als-training",
    });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    expect(statusOf(rig.snapshot())).toMatchObject({ pendingSetupProfileId: "als-training" });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(statusOf(rig.snapshot())).toMatchObject({ setupProfileId: "als-training" });
    expect(statusOf(rig.snapshot())).not.toHaveProperty("pendingSetupProfileId");
  });

  it("D3-SET-001 a profile applied while off is taken at the next switch-on, and a second applied profile replaces the first", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    for (const id of ["als-training", "aed-training"] as const) {
      rig.send({
        type: "setup.changed",
        profileId: SetupProfileIdSchema.parse(id),
        profile: monitorD3AlsTrainingProfile,
      });
    }
    expect(rig.snapshot().context.pending?.profileId).toBe("aed-training");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.profileId).toBe("aed-training");
  });

  it("D3-SET-007 D3-SET-010 D3-SET-069 the device texts follow general.language of the profile in force: a changed language takes effect at the next switch-on and nothing else follows it", () => {
    const czech: MonitorD3SetupProfile = {
      ...withMains(true),
      general: { ...monitorD3FactoryProfile.general, language: "cs" },
    };
    const rig = started(withMains(true));
    expect(languageOf(rig.snapshot())).toBe("en");
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: czech,
    });
    expect(languageOf(rig.snapshot())).toBe("en");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    expect(languageOf(rig.snapshot())).toBe("en");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(languageOf(rig.snapshot())).toBe("cs");
    expect(rig.sound.calls).toEqual(["play tone-startup", "stopAll"]);
  });

  it("D3-SET-012 general.profileName is held in the profile in force and is never part of anything the device reports on its screen state", () => {
    const rig = started(withMains(true));
    expect(rig.snapshot().context.profile.general.profileName).toBe("Factory");
    const reported = JSON.stringify([statusOf(rig.snapshot()), rig.snapshot().value]);
    expect(reported).not.toContain("Factory");
  });

  it("D3-SET-042 simulation.therapyCable gives the pads-cable state unless the instructor set therapyCable; it applies at once and the instructor wins", () => {
    const rig = createRig({ setup: withSimulation({ therapyCable: false }) });
    rigs.push(rig);
    expect(rig.snapshot().context.therapyCable).toBe(false);
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: withSimulation({ therapyCable: true }),
    });
    expect(rig.snapshot().context.therapyCable).toBe(true);
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(rig.snapshot().context.therapyCable).toBe(false);
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: withSimulation({ therapyCable: true }),
    });
    expect(rig.snapshot().context.therapyCable).toBe(false);
  });
});
