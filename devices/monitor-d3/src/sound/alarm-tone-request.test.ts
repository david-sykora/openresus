import { afterEach, describe, expect, it } from "vitest";

import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { beatsUntilHr, quietRig } from "../machine/alarm.test-support.js";
import { createRig, withBattery, withMains } from "../machine/machine-rig.test-support.js";
import { alarmToneRequestOf } from "./alarm-tone-request.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function quiet(alarms: Partial<MonitorD3SetupProfile["alarms"]> = {}): MachineRig {
  const base = withMains(true);
  const rig = quietRig("monitor", { setup: { ...base, alarms: { ...base.alarms, ...alarms } } });
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 alarm tone request", () => {
  it("D3-SND-009 D3-SND-011 D3-SND-019 D3-SET-220 D3-SET-221 D3-SET-222 with no alarm the request is silent and carries the volume and the three factory intervals", () => {
    const rig = quiet();
    expect(alarmToneRequestOf(rig.snapshot(), rig.clock.now())).toEqual({
      audible: "none",
      special: false,
      paused: false,
      reminderTriggers: 0,
      volume: 2,
      reminderVolume: "med",
      intervals: { highS: 10, mediumS: 20, lowS: 20 },
    });
  });

  it("D3-SND-011 D3-SET-220 D3-SET-221 D3-SET-222 D3-SET-215 the intervals and the reminder volume of the settings in force are those of a non-factory profile", () => {
    const rig = quiet({
      toneIntervalHighS: 3,
      toneIntervalMediumS: 30,
      toneIntervalLowS: 16,
      reminderVolume: "high",
      volume: 9,
    });
    expect(alarmToneRequestOf(rig.snapshot(), rig.clock.now())).toMatchObject({
      volume: 9,
      reminderVolume: "high",
      intervals: { highS: 3, mediumS: 30, lowS: 16 },
    });
  });

  it("D3-SND-009 D3-SND-012 the request carries the highest audible level, no special flag for a limit alarm, and the pause flag only while paused or off", () => {
    const rig = quiet();
    beatsUntilHr(rig, 496, 121);
    expect(alarmToneRequestOf(rig.snapshot(), rig.clock.now())).toMatchObject({
      audible: "medium",
      special: false,
      paused: false,
    });
    rig.send({ type: "key.alarmPause" });
    expect(alarmToneRequestOf(rig.snapshot(), rig.clock.now())).toMatchObject({
      audible: "none",
      paused: true,
    });
  });

  it("D3-SND-012 a special alarm decides the tone: the request is special, high, in every state", () => {
    const rig = createRig({ setup: withBattery(10, withMains(false)) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    expect(alarmToneRequestOf(rig.snapshot(), rig.clock.now())).toMatchObject({
      audible: "high",
      special: true,
      paused: true,
    });
  });

  it("D3-SND-013 D3-ALM-127 the request counts the reminders due since the alarm state began: 0 at 59 999 ms, 1 at 60 000 ms, 2 at 120 000 ms of alarm off", () => {
    const rig = createRig({
      setup: { ...withMains(true), alarms: { ...withMains(true).alarms, reminderTone: true } },
    });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    const began = rig.snapshot().context.alarmSignals.state.sinceMs;
    const count = (ms: number): number => {
      rig.advance(began + ms - rig.clock.now());
      return alarmToneRequestOf(rig.snapshot(), rig.clock.now()).reminderTriggers;
    };
    expect([0, 59_999, 60_000, 119_999, 120_000].map(count)).toEqual([0, 0, 1, 1, 2]);
  });
});
