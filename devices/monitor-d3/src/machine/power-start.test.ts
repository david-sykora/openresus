import { afterEach, describe, expect, it } from "vitest";

import { indicatorsOf } from "./indicators.js";
import { createRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";
import { modeOf, statusOf } from "./selectors.js";
import { profileWith } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** A rig of the factory profile with mains on (the factory profile has it off); it is stopped after the test. */
function start(setup = withMains(true)): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The modes a switch-on can enter, with the position of the knob that names each. */
const MODES = ["monitor", "manual", "pacer", "aed"] as const;

describe("MonitorD3 power: the new device", () => {
  it("D3-PWR-002 a new device is off with the knob at off, starts no timer and has sent and played nothing", () => {
    const rig = start();
    expect(rig.power()).toBe("off");
    expect(rig.snapshot().context.knob).toBe("off");
    expect(rig.clock.pendingTimerCount()).toBe(0);
    expect(rig.log).toEqual([]);
  });

  it("D3-PWR-002 the conditions of the profile are in force from creation: mains and the battery slot", () => {
    const rig = start(withBattery(37.5, withMains(true)));
    const { context } = rig.snapshot();
    expect([context.mains, context.battery]).toEqual([true, 37.5]);
    expect(rig.power()).toBe("off");
  });

  it("D3-PWR-036 with the knob at off the device never switches on, whatever mains and battery do", () => {
    const rig = start(withMains(false));
    for (const level of [100, 0, "absent", 50] as const) {
      rig.send({ type: "server.setBattery", level, source: "instructor" });
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      rig.advance(60_000);
    }
    expect(rig.power()).toBe("off");
    expect(rig.log).toEqual([]);
  });
});

describe("MonitorD3 power: the switch-on", () => {
  it("D3-PWR-001 D3-PWR-003 PW01 a turn from off to a mode with power enters starting, sends powerChanged on at the turn, starts the mission and the splash timer", () => {
    const rig = start();
    rig.advance(12_345);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("starting");
    expect(rig.actions).toEqual([{ type: "powerChanged", on: true, at: 12_345 }]);
    expect(rig.snapshot().context.missionStartedAt).toBe(12_345);
    expect(rig.clock.pendingTimerCount()).toBe(1);
    expect(rig.sound.calls).toEqual([]);
  });

  it.each(MODES)(
    "D3-PWR-004 D3-PWR-015 PW03 the mode of the device is the knob position: %s",
    (position) => {
      const rig = start();
      rig.send({ type: "modeKnob.turn", position });
      expect(modeOf(rig.snapshot())).toBe(position);
      rig.advance(2000);
      expect(modeOf(rig.snapshot())).toBe(position);
      expect(rig.snapshot().context.knob).toBe(position);
    },
  );

  it("D3-PWR-010 PW03 the main screen appears at 2.0 s: the state is on, tone-startup is requested once and the lamp test begins", () => {
    const rig = start();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(1999);
    expect(rig.power()).toBe("starting");
    expect(rig.sound.calls).toEqual([]);
    rig.advance(1);
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().matches({ on: { phase: { lampTest: "yellow" } } })).toBe(true);
    expect(rig.sound.calls).toEqual(["play tone-startup"]);
    rig.advance(60_000);
    expect(rig.sound.calls).toEqual(["play tone-startup"]);
  });

  it("D3-PWR-012 PW04 PW05 D3-ALM-110 the lamp is yellow for 1.0 s, red for 1.0 s and at 4.0 s takes over the alarms (the low ECG Lead Off of the unconnected patient: steady yellow), and shows nothing else meanwhile", () => {
    const rig = start();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    const lampAt = (ms: number): string => {
      rig.advance(ms - rig.clock.now());
      const lamp = indicatorsOf(rig.snapshot(), rig.clock.now()).lamp;
      return `${lamp.colour} ${String(lamp.flashing)}`;
    };
    expect([0, 1999, 2000, 2999].map(lampAt)).toEqual([
      "none false",
      "none false",
      "yellow false",
      "yellow false",
    ]);
    expect([3000, 3999, 4000, 10_000].map(lampAt)).toEqual([
      "red false",
      "red false",
      "yellow false",
      "yellow false",
    ]);
  });

  it.each([
    ["monitor", "monitor"],
    ["manual", "manual"],
    ["pacer", "pacer"],
    ["aed", "aed"],
  ] as const)(
    "D3-PWR-013 PW05 when the lamp test ends lampTest.done carries the switch-on mode %s, and not a moment before",
    (position, expected) => {
      const rig = start();
      rig.send({ type: "modeKnob.turn", position });
      rig.advance(3999);
      expect(rig.events.filter((event) => event.type === "lampTest.done")).toEqual([]);
      rig.advance(1);
      expect(rig.events.filter((event) => event.type === "lampTest.done")).toEqual([
        { type: "lampTest.done", switchOnMode: expected },
      ]);
    },
  );

  it.each([
    ["confirmed", "manual"],
    ["confirmed", "pacer"],
    ["password", "manual"],
    ["password", "pacer"],
  ] as const)(
    "D3-PWR-013 D3-PWR-071 D3-PWR-073 with the access %s and the knob at %s the device runs Monitor mode, so lampTest.done carries monitor and the status says monitor",
    (therapyAccess, position) => {
      const rig = start(profileWith({ therapyAccess }));
      rig.send({ type: "modeKnob.turn", position });
      expect(statusOf(rig.snapshot()).mode).toBe("monitor");
      rig.advance(4000);
      expect(rig.events.filter((event) => event.type === "lampTest.done")).toEqual([
        { type: "lampTest.done", switchOnMode: "monitor" },
      ]);
      expect(statusOf(rig.snapshot()).mode).toBe("monitor");
    },
  );

  it.each(["manual", "pacer"] as const)(
    "D3-PWR-013 D3-SET-030 access direct keeps %s as the switch-on mode",
    (position) => {
      const rig = start(profileWith({ therapyAccess: "direct" }));
      rig.send({ type: "modeKnob.turn", position });
      rig.advance(4000);
      expect(rig.events.filter((event) => event.type === "lampTest.done")).toEqual([
        { type: "lampTest.done", switchOnMode: position },
      ]);
    },
  );

  it("D3-PWR-013 PW06 D3-PWR-073 a turn to Manual Defib during the start-up with password access gives the switch-on mode monitor", () => {
    const rig = start(profileWith({ therapyAccess: "password" }));
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(500);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(statusOf(rig.snapshot()).mode).toBe("monitor");
    rig.advance(4000);
    expect(rig.events.filter((event) => event.type === "lampTest.done")).toEqual([
      { type: "lampTest.done", switchOnMode: "monitor" },
    ]);
  });

  it("D3-PWR-014 during starting raw key, soft key and navigation knob events change nothing and request nothing", () => {
    const rig = start();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    const before = rig.snapshot();
    const logBefore = [...rig.log];
    for (const type of [
      "press.charge",
      "release.charge",
      "press.soft1",
      "press.menu",
      "navKnob.press",
    ] as const) {
      rig.send({ type });
    }
    expect(rig.snapshot()).toBe(before);
    expect(rig.log).toEqual(logBefore);
    expect(indicatorsOf(rig.snapshot(), 0).lamp.colour).toBe("none");
  });

  it("D3-PWR-015 PW06 a turn to another mode during starting does not restart the start-up: at 2.0 s the knob's mode at that moment is entered", () => {
    const rig = start();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(1500);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(rig.power()).toBe("starting");
    expect(rig.clock.pendingTimerCount()).toBe(1);
    rig.advance(499);
    expect(rig.power()).toBe("starting");
    rig.advance(1);
    expect(rig.power()).toBe("on");
    expect(modeOf(rig.snapshot())).toBe("aed");
    expect(rig.actions).toHaveLength(1);
    // D3-AED-004, D3-AED-022: the AED protocol begins with the main screen; without a patient the pads are asked for.
    expect(rig.sound.calls).toEqual(["play tone-startup", "speak voice-apply-pads applyPads"]);
  });

  it("D3-PWR-016 PW07 D3-PWR-025 a turn to off during starting abandons it at once: off, powerChanged off is the last action, no countdown, no tone, the splash timer is gone", () => {
    const rig = start();
    rig.advance(100);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(900);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("off");
    expect(rig.log).toEqual(["send powerChanged true", "send powerChanged false"]);
    expect(rig.actions.at(-1)).toEqual({ type: "powerChanged", on: false, at: 1000 });
    expect(rig.clock.pendingTimerCount()).toBe(0);
    rig.advance(10_000);
    expect(rig.power()).toBe("off");
    expect(rig.sound.calls).toEqual([]);
  });

  it("D3-PWR-017 the power-on auto test always passes silently: the machine has no failure state and no test state", () => {
    expect(Object.keys(monitorD3Machine.config.states ?? {})).toEqual([
      "off",
      "noPower",
      "starting",
      "on",
      "shuttingDown",
    ]);
    const rig = start();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2000);
    expect(indicatorsOf(rig.snapshot(), rig.clock.now()).ledService).toBe(false);
  });

  it("D3-PWR-018 no cold start: the first switch-on and a switch-on after an hour off both take exactly 2.0 s", () => {
    const rig = start();
    for (const idleMs of [0, 3_600_000]) {
      rig.advance(idleMs);
      const turnedAt = rig.clock.now();
      rig.send({ type: "modeKnob.turn", position: "pacer" });
      rig.advance(1999);
      expect(rig.power()).toBe("starting");
      rig.advance(1);
      expect(rig.power()).toBe("on");
      expect(rig.clock.now() - turnedAt).toBe(2000);
      rig.send({ type: "modeKnob.turn", position: "off" });
      rig.advance(12_500);
      expect(rig.power()).toBe("off");
    }
  });

  it("D3-PWR-019 tone-startup is requested at every start-up, the automatic restart included, and nothing else is played", () => {
    const rig = start(withBattery(50));
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2000);
    rig.send({ type: "server.setBattery", level: 0, source: "instructor" });
    expect(rig.power()).toBe("noPower");
    rig.advance(5000);
    rig.send({ type: "server.setBattery", level: 50, source: "instructor" });
    expect(rig.power()).toBe("starting");
    rig.advance(2000);
    expect(rig.sound.calls.filter((call) => call === "play tone-startup")).toHaveLength(2);
    expect(rig.sound.calls.filter((call) => call.startsWith("play"))).toHaveLength(2);
  });

  it("D3-PWR-035 PW02 a turn from off to a mode without power gives noPower with nothing visible, and the device switches on as PW01 when power comes", () => {
    const rig = createRig({ setup: withBattery(0) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("noPower");
    expect(rig.log).toEqual([]);
    expect(rig.clock.pendingTimerCount()).toBe(0);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(rig.power()).toBe("starting");
    expect(rig.log).toEqual(["send powerChanged true"]);
  });
});
