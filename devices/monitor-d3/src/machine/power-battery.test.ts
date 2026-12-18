import { afterEach, describe, expect, it } from "vitest";

import { SetupProfileIdSchema, monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { DEVICE_TARGETS } from "../cursor/cursor-targets.js";
import { NO_TARGETS } from "../input/focus-target.js";
import { BLANK_SOFT_KEYS, DEVICE_SOFT_KEYS } from "../input/soft-keys.js";
import { createRig, withBattery, withMains, withSimulation } from "./machine-rig.test-support.js";
import {
  batteryConditionsOf,
  batteryDepletedDialog,
  batterySymbolOf,
  isPowered,
  powerStateOf,
} from "./selectors.js";

import type { TargetSource } from "../input/focus-target.js";
import type { SoftKeySource } from "../input/soft-keys.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** A device on a profile, switched on into the monitor mode; with `settleMs` it runs on, the log cleared. */
function started(
  setup: MonitorD3SetupProfile,
  settleMs = 4000,
  softKeys: SoftKeySource = DEVICE_SOFT_KEYS,
  targets: TargetSource = DEVICE_TARGETS,
): MachineRig {
  const rig = createRig({ setup, softKeys, targets });
  rigs.push(rig);
  rig.send({ type: "modeKnob.turn", position: "monitor" });
  rig.advance(settleMs);
  rig.log.length = 0;
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

const battery = (level: number | "absent") =>
  ({ type: "server.setBattery", level, source: "instructor" }) as const;
const mains = (on: boolean) => ({ type: "server.setMains", on, source: "instructor" }) as const;

describe("MonitorD3 conditions: the battery slot and mains", () => {
  it("D3-PWR-040 D3-SET-040 D3-SET-041 PW22 without an instructor condition the profile's simulation.battery1 and simulation.mains give the state", () => {
    const rig = createRig({ setup: withBattery(55, withMains(true)) });
    rigs.push(rig);
    const { context } = rig.snapshot();
    expect([context.battery, context.mains]).toEqual([55, true]);
    expect([context.batteryConditionSet, context.mainsConditionSet]).toEqual([false, false]);
  });

  it("D3-PWR-040 D3-SET-002 D3-SET-040 D3-SET-041 PW22 PW23 a profile applied in any power state sets the simulation fields at once, where no instructor condition is set", () => {
    const rig = createRig({ setup: withBattery(100, withMains(false)) });
    rigs.push(rig);
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: withSimulation({ mains: true, battery1: { kind: "charged", chargePercent: 33 } }),
    });
    const { context } = rig.snapshot();
    expect([context.battery, context.mains]).toEqual([33, true]);
    expect(rig.power()).toBe("off");
  });

  it("D3-PWR-040 an instructor condition wins over the profile: a later profile does not change a battery or mains the instructor set", () => {
    const rig = createRig({ setup: withBattery(100, withMains(false)) });
    rigs.push(rig);
    rig.send(battery(20));
    rig.send(mains(true));
    rig.send({
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: withSimulation({ mains: false, battery1: { kind: "absent" } }),
    });
    const { context } = rig.snapshot();
    expect([context.battery, context.mains]).toEqual([20, true]);
    expect([context.batteryConditionSet, context.mainsConditionSet]).toEqual([true, true]);
  });

  it("D3-PWR-040 D3-PWR-042 PW22 a condition applies at once in every power state: off, noPower, starting, on and the countdown", () => {
    const rig = createRig({ setup: withBattery(100, withMains(true)) });
    rigs.push(rig);
    const seen: (number | "absent")[] = [];
    const mark = (level: number): void => {
      rig.send(battery(level));
      seen.push(rig.snapshot().context.battery);
    };
    mark(90);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    mark(80);
    rig.advance(2000);
    mark(70);
    rig.send({ type: "modeKnob.turn", position: "off" });
    mark(60);
    expect(rig.power()).toBe("shuttingDown");
    expect(seen).toEqual([90, 80, 70, 60]);
  });

  it("D3-PWR-041 the battery is neither drained nor charged: ten hours on battery and on mains leave the charge as set", () => {
    const rig = started(withBattery(50, withMains(false)));
    rig.advance(36_000_000);
    expect(rig.snapshot().context.battery).toBe(50);
    rig.send(mains(true));
    rig.advance(36_000_000);
    expect(rig.snapshot().context.battery).toBe(50);
  });

  it("D3-PWR-042 a change of the supply while on changes only the indicators, the battery symbol and the battery conditions: the state and the mode go on", () => {
    const rig = started(withBattery(80, withMains(true)));
    const before = JSON.stringify(rig.snapshot().value);
    rig.send(mains(false));
    rig.send(battery(50));
    expect(JSON.stringify(rig.snapshot().value)).toBe(before);
    expect(rig.log).toEqual([]);
    expect(isPowered(rig.snapshot())).toBe(true);
  });

  it("D3-PWR-043 the battery symbol state follows the charge only: absent, empty up to 10, one level per 20 %", () => {
    const rig = createRig({ setup: withBattery(100) });
    rigs.push(rig);
    const symbols = [0, 10, 11, 20, 21, 40, 41, 60, 61, 80, 81, 100].map((level) => {
      rig.send(battery(level));
      return batterySymbolOf(rig.snapshot());
    });
    expect(symbols).toEqual([
      "empty",
      "empty",
      "level1",
      "level1",
      "level2",
      "level2",
      "level3",
      "level3",
      "level4",
      "level4",
      "level5",
      "level5",
    ]);
    rig.send(battery("absent"));
    expect(batterySymbolOf(rig.snapshot())).toBe("absent");
    rig.send(mains(true));
    rig.send(battery(30));
    expect(batterySymbolOf(rig.snapshot())).toBe("level2");
  });
});

describe("MonitorD3 conditions: low, depleted and no battery", () => {
  it("D3-PWR-044 the Low Battery condition holds with mains off and a charge above 2 % up to 10 %, from the main screen on; it ends with mains or a charge above 10 %", () => {
    const rig = started(withBattery(100, withMains(false)));
    const low = (level: number | "absent", mainsOn = false): boolean => {
      rig.send(mains(mainsOn));
      rig.send(battery(level));
      return batteryConditionsOf(rig.snapshot()).lowBattery;
    };
    expect([low(11), low(10), low(2.001), low(2), low(3), low(10.5)]).toEqual([
      false,
      true,
      true,
      false,
      true,
      false,
    ]);
    expect(low(5, true)).toBe(false);
    expect(low("absent")).toBe(false);
  });

  it("D3-PWR-044 the Low Battery condition is replaced by the depleted condition below 2 %", () => {
    const rig = started(withBattery(5, withMains(false)));
    expect(batteryConditionsOf(rig.snapshot())).toEqual({
      lowBattery: true,
      noBattery: false,
      depleted: false,
    });
    rig.send(battery(2));
    expect(batteryConditionsOf(rig.snapshot())).toEqual({
      lowBattery: false,
      noBattery: false,
      depleted: true,
    });
  });

  it("D3-PWR-045 D3-PWR-046 the depleted condition holds with mains off and a charge above 0 % up to 2 %: the dialog state exists, a mode change keeps it, it ends with mains or a charge above 2 %", () => {
    const rig = started(withBattery(1.5, withMains(false)));
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
    rig.send(battery(2));
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
    rig.send(battery(2.001));
    expect(batteryDepletedDialog(rig.snapshot())).toBe(false);
    rig.send(battery(1));
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
    rig.send(mains(true));
    expect(batteryDepletedDialog(rig.snapshot())).toBe(false);
  });

  it("D3-PWR-046 the depleted dialog takes no input: every control acts as without it, so keys without a function, blank soft keys and the navigation knob change nothing under it", () => {
    const rig = started(withBattery(1, withMains(false)), 4000, BLANK_SOFT_KEYS, NO_TARGETS);
    const before = rig.snapshot();
    for (const type of ["press.soft2", "release.soft2", "navKnob.press"] as const) {
      rig.send({ type });
    }
    expect(rig.snapshot()).toBe(before);
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
  });

  it("D3-PWR-047 PW19 PW21 180 s after the depleted condition began the device switches off as at a loss of power: noPower, depletedOff, stopAll then powerChanged off; 179.999 s does not", () => {
    const rig = started(withBattery(1, withMains(false)), 2000);
    rig.advance(179_999);
    expect(rig.power()).toBe("on");
    rig.advance(1);
    expect(rig.power()).toBe("noPower");
    expect(rig.snapshot().context.depletedOff).toBe(true);
    expect(rig.log).toEqual(["stopAll", "send powerChanged false"]);
    expect(rig.snapshot().context.lossAt).toBe(rig.clock.now());
    expect(rig.snapshot().context.knob).toBe("monitor");
  });

  it("D3-PWR-047 PW20 the 180 s are cancelled when the condition ends and run again from its next beginning", () => {
    const rig = started(withBattery(1, withMains(false)));
    rig.advance(100_000);
    rig.send(mains(true));
    rig.advance(200_000);
    expect(rig.power()).toBe("on");
    rig.send(mains(false));
    rig.advance(179_999);
    expect(rig.power()).toBe("on");
    rig.advance(1);
    expect(rig.power()).toBe("noPower");
  });

  it("D3-PWR-047 D3-PWR-050 OQ-2406 a cancelled switch-off brings the main screen back and the 180 s start anew while the depleted condition holds", () => {
    const rig = started(withBattery(1, withMains(false)), 2000);
    rig.advance(100_000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(3000);
    expect(batteryDepletedDialog(rig.snapshot())).toBe(false);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
    rig.advance(179_999);
    expect(rig.power()).toBe("on");
    rig.advance(1);
    expect(rig.power()).toBe("noPower");
  });

  it("D3-PWR-048 the No Battery condition holds while the device is on without a battery (on mains) and ends with a battery", () => {
    const rig = started(withBattery("absent", withMains(true)));
    expect(batteryConditionsOf(rig.snapshot()).noBattery).toBe(true);
    rig.send(battery(40));
    expect(batteryConditionsOf(rig.snapshot()).noBattery).toBe(false);
  });

  it("D3-PWR-049 battery faults do not exist: the conditions are low, depleted and no battery only, and the instructor sets a charge or absent", () => {
    const rig = started(withBattery(100, withMains(true)));
    expect(Object.keys(batteryConditionsOf(rig.snapshot())).sort()).toEqual([
      "depleted",
      "lowBattery",
      "noBattery",
    ]);
    expect(monitorD3FactoryProfile.simulation.battery1).toEqual({
      kind: "charged",
      chargePercent: 100,
    });
  });

  it("D3-PWR-050 the conditions are evaluated from the moment the main screen appears and not in starting or shuttingDown; the 180 s run from the main screen when the depleted condition holds at switch-on", () => {
    const rig = createRig({ setup: withBattery(2, withMains(false)) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(batteryConditionsOf(rig.snapshot()).depleted).toBe(false);
    rig.advance(2000);
    expect(batteryConditionsOf(rig.snapshot()).depleted).toBe(true);
    rig.advance(179_999);
    expect(rig.power()).toBe("on");
    rig.advance(1);
    expect(rig.power()).toBe("noPower");

    const other = createRig({ setup: withBattery(2, withMains(false)) });
    rigs.push(other);
    other.send({ type: "modeKnob.turn", position: "monitor" });
    other.advance(4000);
    other.send({ type: "modeKnob.turn", position: "off" });
    expect(powerStateOf(other.snapshot())).toBe("shuttingDown");
    expect(batteryConditionsOf(other.snapshot())).toEqual({
      lowBattery: false,
      noBattery: false,
      depleted: false,
    });
  });
});
