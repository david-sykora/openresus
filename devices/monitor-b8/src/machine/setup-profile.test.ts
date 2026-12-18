import { afterEach, describe, expect, it } from "vitest";

import { FACTORY_SETUP_PROFILE_ID, monitorB8AlarmTrainingProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { ALARM_TRAINING_ID as ALARM_TRAINING } from "../host.test-support.js";
import { eventOfCommand, statusOf } from "./index.js";
import { createRig, withMains, withStartMode } from "./machine-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

function start(...args: Parameters<typeof createRig>): MachineRig {
  const rig = createRig(...args);
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The alarm-training profile with a name and a start mode of the test. */
function profile(overrides: Partial<MonitorB8SetupProfile> = {}): MonitorB8SetupProfile {
  return { ...monitorB8AlarmTrainingProfile, ...overrides };
}

describe("MonitorB8 setup profile in force and pending", () => {
  it("B8-SET-001 PW17 a profile applied in any state is pending: the status names it, the profile in force stays", () => {
    for (const bring of [[], [{ type: "press.power" }]] as const) {
      const rig = start();
      bring.forEach(rig.send);
      rig.send({ type: "setup.changed", profileId: ALARM_TRAINING, profile: profile() });
      expect(statusOf(rig.snapshot())).toMatchObject({
        setupProfileId: FACTORY_SETUP_PROFILE_ID,
        pendingSetupProfileId: ALARM_TRAINING,
      });
      expect(rig.snapshot().context.settings.general.profileName).toBe("Adult ICU");
    }
  });

  it("B8-SET-001 B8-SET-011 B8-PWR-005 PW01 the next switch-on with the button takes the pending profile into force and clears it, with its profile name", () => {
    const rig = start();
    rig.send({ type: "setup.changed", profileId: ALARM_TRAINING, profile: profile() });
    rig.send({ type: "press.power" });
    expect(statusOf(rig.snapshot())).toEqual({
      powered: true,
      setupProfileId: ALARM_TRAINING,
      mains: true,
      nibp: { measuring: false, intervalMin: null },
    });
    expect(rig.snapshot().context.settings.general.profileName).toBe("Alarm Training");
  });

  it("B8-SET-001 the pending profile is taken at the next switch-on also with the instant start", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({
      type: "setup.changed",
      profileId: ALARM_TRAINING,
      profile: profile({ simulation: { mains: true, startMode: "instant" } }),
    });
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.profileId).toBe(ALARM_TRAINING);
    expect(rig.power()).toBe("on");
  });

  it("B8-SET-002 B8-SET-021 PW17 the simulation group applies at once, also in standby: the start mode counts at the next press", () => {
    const rig = start();
    rig.send({
      type: "setup.changed",
      profileId: ALARM_TRAINING,
      profile: profile({ simulation: { mains: true, startMode: "instant" } }),
    });
    expect(rig.snapshot().context.settings.simulation.startMode).toBe("instant");
    expect(rig.snapshot().context.settings.general.profileName).toBe("Adult ICU");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
  });

  it("B8-SET-021 a start mode of realistic is used at the next switch-on after the profile that said instant was replaced", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({
      type: "setup.changed",
      profileId: FACTORY_SETUP_PROFILE_ID,
      profile: withStartMode("realistic"),
    });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("starting");
  });

  it("B8-SET-002 B8-SET-020 B8-PWR-040 simulation.mains of an applied profile sets mains at once unless the instructor set the condition", () => {
    const profileWithoutMains = profile({ simulation: { mains: false, startMode: "instant" } });
    const free = start();
    free.send({ type: "setup.changed", profileId: ALARM_TRAINING, profile: profileWithoutMains });
    expect(free.power()).toBe("noPower");
    expect(statusOf(free.snapshot()).mains).toBe(false);
    free.send({
      type: "setup.changed",
      profileId: FACTORY_SETUP_PROFILE_ID,
      profile: withMains(true),
    });
    expect(free.power()).toBe("standby");
    const conditioned = start();
    conditioned.send({ type: "server.setMains", on: true, source: "instructor" });
    conditioned.send({
      type: "setup.changed",
      profileId: ALARM_TRAINING,
      profile: profileWithoutMains,
    });
    expect(conditioned.power()).toBe("standby");
    expect(statusOf(conditioned.snapshot()).mains).toBe(true);
  });

  it("B8-SET-020 B8-PWR-040 an instructor condition set after a profile wins over the mains of the profile applied later", () => {
    const rig = start();
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({
      type: "setup.changed",
      profileId: FACTORY_SETUP_PROFILE_ID,
      profile: withMains(true),
    });
    expect(rig.power()).toBe("noPower");
    expect(rig.snapshot().context.mainsConditionSet).toBe(true);
  });

  it("B8-PWR-040 mains from a profile does not count as the instructor's condition", () => {
    const rig = start({ setup: withMains(false) });
    rig.send({
      type: "setup.changed",
      profileId: FACTORY_SETUP_PROFILE_ID,
      profile: withMains(true),
    });
    expect(rig.power()).toBe("standby");
    expect(rig.snapshot().context.mainsConditionSet).toBe(false);
    rig.send({
      type: "setup.changed",
      profileId: FACTORY_SETUP_PROFILE_ID,
      profile: withMains(false),
    });
    expect(rig.power()).toBe("noPower");
  });

  it("B8-PWR-050 B8-SET-003 a setting of the trainee applies at once and lasts until the next switch-on with the button, never in the profile", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    const changed = {
      ...rig.snapshot().context.settings,
      general: { language: "cs", profileName: "Mine" },
    } as const;
    rig.send({ type: "trainee.settingsChanged", settings: changed });
    expect(rig.snapshot().context.settings.general.profileName).toBe("Mine");
    expect(rig.snapshot().context.profile.general.profileName).toBe("Adult ICU");
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.settings.general.profileName).toBe("Adult ICU");
  });

  it("B8-PWR-047 reports powered, mains and the profile in force always, and no pending profile when none waits", () => {
    const rig = start();
    expect(statusOf(rig.snapshot())).toEqual({
      powered: false,
      setupProfileId: "factory",
      mains: true,
    });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(statusOf(rig.snapshot())).toEqual({
      powered: false,
      setupProfileId: "factory",
      mains: false,
    });
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.send({ type: "press.power" });
    expect(statusOf(rig.snapshot()).powered).toBe(true);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(statusOf(rig.snapshot())).toEqual({
      powered: false,
      setupProfileId: "factory",
      mains: false,
    });
  });
});

describe("MonitorB8 commands of the server", () => {
  it("B8-PWR-040 B8-SET-001 maps setAuxPower to the instructor's mains event and applySetupProfile to setup.changed", () => {
    expect(eventOfCommand({ type: "setAuxPower", on: false })).toEqual({
      type: "server.setMains",
      on: false,
      source: "instructor",
    });
    expect(
      eventOfCommand({ type: "applySetupProfile", profileId: ALARM_TRAINING, profile: profile() }),
    ).toEqual({ type: "setup.changed", profileId: ALARM_TRAINING, profile: profile() });
  });

  it("B8-NBP-060 the commands setNextNibpFailure and failNibpNow become the events nibp.armFailure and nibp.failNow; null clears the armed failure", () => {
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" })).toEqual({
      type: "nibp.armFailure",
      kind: "motion",
    });
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: null })).toEqual({
      type: "nibp.armFailure",
      kind: null,
    });
    expect(eventOfCommand({ type: "failNibpNow", kind: "airLeak" })).toEqual({
      type: "nibp.failNow",
      kind: "airLeak",
    });
  });
});
