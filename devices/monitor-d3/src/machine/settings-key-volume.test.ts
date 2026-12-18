import { afterEach, describe, expect, it } from "vitest";

import {
  SetupProfileIdSchema,
  monitorD3AlsTrainingProfile,
  monitorD3FactoryProfile,
} from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createRig } from "./machine-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The factory profile with mains on and a key volume. */
function withKeyVolume(volume: number): MonitorD3SetupProfile {
  return {
    ...monitorD3FactoryProfile,
    simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
    sounds: { keyVolume: volume },
  };
}

function started(setup: MonitorD3SetupProfile): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  rig.send({ type: "modeKnob.turn", position: "monitor" });
  rig.advance(2000);
  return rig;
}

describe("MonitorD3 key volume setting", () => {
  it("D3-SET-300 the key volume at switch-on is sounds.keyVolume of the profile: 2 in the factory profile, 7 in a profile that sets 7, 0 and 10 at the ends", () => {
    expect(monitorD3FactoryProfile.sounds.keyVolume).toBe(2);
    for (const volume of [0, 2, 7, 10]) {
      const rig = started(withKeyVolume(volume));
      expect(rig.snapshot().context.traineeSettings.keyVolume, String(volume)).toBe(volume);
    }
  });

  it("D3-SET-300 D3-SND-004 D3-SET-003 a change of the trainee lasts until switch-off, survives a mode change and never writes the profile", () => {
    const rig = started(withKeyVolume(7));
    const profile = rig.snapshot().context.profile;
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, keyVolume: 3 },
    });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(60_000);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(3);
    expect(rig.snapshot().context.profile).toBe(profile);
    expect(rig.snapshot().context.profile.sounds.keyVolume).toBe(7);
  });

  it("D3-SET-300 every switch-on starts with the volume of the profile: the change of the trainee is gone after a switch-off", () => {
    const rig = started(withKeyVolume(7));
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...rig.snapshot().context.traineeSettings, keyVolume: 0 },
    });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(13_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(7);
  });

  it("D3-SET-300 D3-SET-001 a profile applied while the device is on gives its key volume at the next switch-on, not before", () => {
    const rig = started(withKeyVolume(7));
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: { ...monitorD3AlsTrainingProfile, sounds: { keyVolume: 9 } },
    });
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(7);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(13_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(9);
  });

  it("D3-SET-300 the key volume in force changes only through trainee.settingsChanged, not with the category", () => {
    const rig = started(withKeyVolume(7));
    rig.send({ type: "category.set", category: "pediatric" });
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(7);
    expect(rig.snapshot().context.traineeSettings.category).toBe("pediatric");
  });
});
