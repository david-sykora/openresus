import { afterEach, describe, expect, it } from "vitest";

import { SetupProfileIdSchema, monitorD3AlsTrainingProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { modeOf, powerStateOf, screenViewOf } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** A device on a profile, switched on into the monitor mode and run until the lamp test is over, its log cleared. */
function running(setup: MonitorD3SetupProfile, recordModes = false): MachineRig {
  const rig = createRig({ setup, recordModes });
  rigs.push(rig);
  rig.send({ type: "modeKnob.turn", position: "monitor" });
  rig.advance(4000);
  rig.log.length = 0;
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** What the instructor sets: the battery and mains. */
const battery = (level: number | "absent") =>
  ({ type: "server.setBattery", level, source: "instructor" }) as const;
const mains = (on: boolean) => ({ type: "server.setMains", on, source: "instructor" }) as const;

describe("MonitorD3 power: power sources", () => {
  it.each([
    [true, 100, true],
    [true, 0, true],
    [true, "absent", true],
    [false, 100, true],
    [false, 0.5, true],
    [false, 0, false],
    [false, "absent", false],
  ] as const)(
    "D3-PWR-030 power is available with mains on or a battery above 0 %%: mains %s, battery %s, available %s",
    (mainsOn, level, available) => {
      const rig = createRig({ setup: withBattery(level, withMains(mainsOn)) });
      rigs.push(rig);
      rig.send({ type: "modeKnob.turn", position: "monitor" });
      expect(powerStateOf(rig.snapshot())).toBe(available ? "starting" : "noPower");
    },
  );

  it("D3-PWR-031 PW14 loss of power while on: dark at once, the stop actions then powerChanged off, noPower, the loss time and the settings in force are kept", () => {
    const rig = running(withBattery("absent", withMains(true)), true);
    rig.send({ type: "category.set", category: "pediatric" });
    rig.advance(1234);
    rig.send(mains(false));
    expect(rig.power()).toBe("noPower");
    expect(screenViewOf(rig.snapshot())).toBe("dark");
    expect(rig.log).toEqual(["exit monitor", "stopAll", "send powerChanged false"]);
    expect(rig.snapshot().context.lossAt).toBe(rig.clock.now());
    expect(rig.snapshot().context.traineeSettings.category).toBe("pediatric");
    expect(rig.actions.at(-1)).toMatchObject({ on: false, at: rig.clock.now() });
  });

  it("D3-PWR-031 PW14 a battery set to 0 % or removed while mains is off is a loss of power as well", () => {
    for (const level of [0, "absent"] as const) {
      const rig = running(withBattery(80, withMains(false)));
      rig.send(battery(level));
      expect(rig.power()).toBe("noPower");
    }
  });

  it("D3-PWR-031 PW14 a loss of power during starting goes dark at once without a tone and reports powerChanged off", () => {
    const rig = createRig({ setup: withBattery("absent", withMains(true)) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(1000);
    rig.send(mains(false));
    expect(rig.power()).toBe("noPower");
    expect(rig.log).toEqual(["send powerChanged true", "stopAll", "send powerChanged false"]);
    rig.advance(10_000);
    expect(rig.power()).toBe("noPower");
    expect(rig.sound.calls).toEqual(["stopAll"]);
  });

  it("D3-PWR-031 PW14 a loss of power during the countdown reports powerChanged off, in the closing phase it is not sent again", () => {
    const first = running(withBattery("absent", withMains(true)));
    first.send({ type: "modeKnob.turn", position: "off" });
    first.advance(3000);
    first.send(mains(false));
    expect(first.power()).toBe("noPower");
    expect(first.log).toEqual(["stopAll", "send powerChanged false"]);

    const second = running(withBattery("absent", withMains(true)));
    second.send({ type: "modeKnob.turn", position: "off" });
    second.advance(10_500);
    expect(second.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
    second.log.length = 0;
    second.send(mains(false));
    expect(second.power()).toBe("noPower");
    expect(second.log).toEqual(["stopAll"]);
    expect(second.powerChanges().filter((change) => !change.on)).toHaveLength(1);
  });

  it("D3-PWR-032 PW18 in noPower the knob position changes and nothing else happens; a turn to off gives off and the device does not restart when power returns", () => {
    const rig = running(withBattery("absent", withMains(true)));
    rig.send(mains(false));
    rig.log.length = 0;
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(rig.power()).toBe("noPower");
    expect(rig.snapshot().context.knob).toBe("aed");
    expect(rig.log).toEqual([]);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("off");
    expect(rig.snapshot().context.lossAt).toBeUndefined();
    rig.send(mains(true));
    rig.advance(10_000);
    expect(rig.power()).toBe("off");
    expect(rig.log).toEqual([]);
  });
});

describe("MonitorD3 power: restart after a loss", () => {
  /** A device with another profile pending (the same simulation group) and a pediatric category, switched off by the loss of mains. */
  function lostWithSettings(): MachineRig {
    const setup = withBattery("absent", withMains(true));
    const rig = running(setup);
    rig.send({ type: "category.set", category: "pediatric" });
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: { ...monitorD3AlsTrainingProfile, simulation: setup.simulation },
    });
    rig.send(mains(false));
    rig.log.length = 0;
    return rig;
  }

  it("D3-PWR-033 D3-PWR-034 PW15 power returning less than 60 s after the loss restarts by itself in the knob's mode with the settings kept and the pending profile still pending", () => {
    const rig = lostWithSettings();
    rig.advance(59_999);
    rig.send(mains(true));
    expect(rig.power()).toBe("starting");
    expect(rig.log).toEqual(["send powerChanged true"]);
    expect(rig.snapshot().context.traineeSettings.category).toBe("pediatric");
    expect(rig.snapshot().context.pending?.profileId).toBe("als-training");
    expect(rig.snapshot().context.profileId).toBe("factory");
    expect(rig.snapshot().context.missionStartedAt).toBe(rig.clock.now());
    expect(rig.snapshot().context.lossAt).toBeUndefined();
    rig.advance(2000);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(rig.sound.calls.filter((call) => call === "play tone-startup")).toHaveLength(2);
  });

  it("D3-PWR-034 D3-PWR-035 PW16 power returning 60 s or more after the loss applies the profile as at a switch-on: the pending profile becomes the one in force, the trainee's changes are gone", () => {
    const rig = lostWithSettings();
    rig.advance(60_000);
    rig.send(mains(true));
    expect(rig.power()).toBe("starting");
    expect(rig.snapshot().context.traineeSettings.category).toBe("adult");
    expect(rig.snapshot().context.pending).toBeUndefined();
    expect(rig.snapshot().context.profileId).toBe("als-training");
  });

  it("D3-PWR-033 D3-PWR-047 PW17 after the automatic switch-off only mains on or a charge above 2 % counts as the return of power", () => {
    const rig = running(withBattery(2, withMains(false)));
    rig.advance(180_000);
    expect(rig.power()).toBe("noPower");
    expect(rig.snapshot().context.depletedOff).toBe(true);
    rig.send(battery(0));
    rig.send(battery(1));
    rig.send(battery(2));
    expect(rig.power()).toBe("noPower");
    rig.send(battery(2.001));
    expect(rig.power()).toBe("starting");
    expect(rig.snapshot().context.depletedOff).toBe(false);
  });

  it("D3-PWR-033 PW17 after the automatic switch-off mains returning restarts the device", () => {
    const rig = running(withBattery(1, withMains(false)));
    rig.advance(180_000);
    rig.send(mains(true));
    expect(rig.power()).toBe("starting");
  });

  it("D3-PWR-033 a restart needs the knob at a mode position: with the knob at off the device stays off", () => {
    const rig = running(withBattery("absent", withMains(true)));
    rig.send(mains(false));
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.send(mains(true));
    expect(rig.power()).toBe("off");
  });
});
