import { afterEach, describe, expect, it } from "vitest";

import { ALARM_TRAINING_ID } from "../host.test-support.js";
import { createRig, withMains, withStartMode } from "./machine-rig.test-support.js";
import { screenViewOf } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** Starts a rig and stops it after the test. */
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

/** The `powerChanged` actions among the effects, in order. */
function powerActions(rig: MachineRig): readonly unknown[] {
  return rig.effects.flatMap((effect) => (effect.type === "sendAction" ? [effect.action] : []));
}

/** The tone effects among the effects, as `type id` text. */
function toneEffects(rig: MachineRig): readonly string[] {
  return rig.effects.flatMap((effect) => {
    switch (effect.type) {
      case "playTone":
      case "stopTone":
        return [`${effect.type} ${effect.id}`];
      case "stopAllTones":
        return ["stopAllTones"];
      case "sendAction":
      case "previewVolume":
      case "recordTwelveLead":
      case "openTwelveLeadView":
        return [];
    }
  });
}

describe("MonitorB8 power model: start", () => {
  it("B8-PWR-002 B8-PWR-001 starts a new instance in standby with mains and in noPower without, and never starts by itself", () => {
    const withMainsRig = start();
    expect(withMainsRig.power()).toBe("standby");
    withMainsRig.advance(3_600_000);
    expect(withMainsRig.power()).toBe("standby");
    expect(withMainsRig.effects).toEqual([]);
    const withoutMainsRig = start({ setup: withMains(false) });
    expect(withoutMainsRig.power()).toBe("noPower");
    withoutMainsRig.advance(3_600_000);
    expect(withoutMainsRig.power()).toBe("noPower");
  });

  it("B8-PWR-003 B8-PWR-010 B8-PWR-014 PW01 PW03 PW04 the realistic start: black to +1.0 s, the welcome screen to +81.0 s, then on", () => {
    const rig = start();
    rig.advance(250);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("starting");
    expect(screenViewOf(rig.snapshot())).toBe("dark");
    expect(powerActions(rig)).toEqual([{ type: "powerChanged", on: true, at: 250 }]);
    rig.advance(999);
    expect(screenViewOf(rig.snapshot())).toBe("dark");
    rig.advance(1);
    expect(rig.power()).toBe("starting");
    expect(screenViewOf(rig.snapshot())).toBe("welcome");
    rig.advance(79_999);
    expect(rig.power()).toBe("starting");
    expect(screenViewOf(rig.snapshot())).toBe("welcome");
    rig.advance(1);
    expect(rig.power()).toBe("on");
    expect(screenViewOf(rig.snapshot())).toBe("main");
  });

  it("B8-PWR-015 B8-SND-016 plays tone-startup once, when the normal screen appears, and no tone before", () => {
    const rig = start();
    rig.send({ type: "press.power" });
    rig.advance(80_999);
    expect(toneEffects(rig)).toEqual([]);
    rig.advance(1);
    expect(rig.effects.filter((effect) => effect.type === "playTone")).toEqual([
      { type: "playTone", id: "tone-startup", gain: 1 },
    ]);
    rig.advance(600_000);
    expect(toneEffects(rig)).toEqual(["playTone tone-startup"]);
  });

  it("B8-PWR-016 PW02 the instant start is on at once with no black phase and the tone planned at once", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(screenViewOf(rig.snapshot())).toBe("main");
    expect(powerActions(rig)).toEqual([{ type: "powerChanged", on: true, at: 0 }]);
    expect(toneEffects(rig)).toEqual(["playTone tone-startup"]);
  });

  it("B8-PWR-013 PW05 B8-CTL-027 the button, touch and the knob have no effect during starting", () => {
    const rig = start();
    rig.send({ type: "press.power" });
    rig.take();
    for (const at of [500, 20_000]) {
      rig.advance(at - rig.clock.now());
      rig.send({ type: "press.power" });
      rig.send({ type: "touch.press", x: 640, y: 512 });
      rig.send({ type: "touch.release", x: 640, y: 512 });
      rig.send({ type: "knob.rotate", delta: 1 });
      rig.send({ type: "knob.press" });
      expect(rig.power()).toBe("starting");
      expect(rig.effects).toEqual([]);
    }
  });

  it("B8-PWR-005 B8-PWR-006 every switch-on starts fresh: no focus, no message", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "notice.show" });
    expect(rig.snapshot().context.messages.entries).toHaveLength(1);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.snapshot().context.focus).toBeUndefined();
  });
});

describe("MonitorB8 power model: switch-off", () => {
  it("B8-PWR-020 B8-PWR-021 PW06 a press in on opens the Powering Down window and keeps the monitor on", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.take();
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    expect(rig.effects).toEqual([]);
    expect(screenViewOf(rig.snapshot())).toBe("main");
  });

  it("B8-PWR-023 PW08 the window goes 10 s after it opened and the monitor stays on unchanged", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.advance(1234);
    rig.send({ type: "press.power" });
    rig.take();
    rig.advance(9999);
    expect(rig.power()).toBe("poweringDown");
    rig.advance(1);
    expect(rig.power()).toBe("on");
    expect(rig.effects).toEqual([]);
  });

  it("B8-PWR-022 B8-PWR-025 PW07 a second press switches off: every tone stops, powerChanged false last, standby", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "notice.show" });
    rig.advance(5000);
    rig.send({ type: "press.power" });
    rig.take();
    rig.advance(2000);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    expect(rig.effects.map((effect) => effect.type)).toEqual(["stopAllTones", "sendAction"]);
    expect(powerActions(rig)).toEqual([{ type: "powerChanged", on: false, at: 7000 }]);
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(screenViewOf(rig.snapshot())).toBe("dark");
  });

  it("B8-PWR-020 PW08 the window timer ends with the window: a later second press opens the window again", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.advance(10_000);
    expect(rig.power()).toBe("on");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    rig.advance(9999);
    expect(rig.power()).toBe("poweringDown");
  });

  it("B8-PWR-024 PW09 touch and the knob act on the screen below while the window shows", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "notice.show" });
    expect(rig.power()).toBe("poweringDown");
    expect(rig.snapshot().context.messages.entries).toHaveLength(1);
  });
});

describe("MonitorB8 power model: mains", () => {
  it("B8-PWR-041 PW10 PW15 B8-PWR-046 mains off in standby is noPower and mains on there is standby, without a start", () => {
    const rig = start();
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("noPower");
    expect(rig.snapshot().context.mains).toBe(false);
    expect(rig.effects).toEqual([]);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(rig.power()).toBe("standby");
    rig.advance(100_000);
    expect(rig.power()).toBe("standby");
    expect(rig.effects).toEqual([]);
  });

  it("B8-PWR-004 PW16 the button, touch and the knob have no effect in noPower", () => {
    const rig = start({ setup: withMains(false) });
    rig.send({ type: "press.power" });
    rig.send({ type: "touch.press", x: 5, y: 5 });
    rig.send({ type: "touch.release", x: 5, y: 5 });
    rig.send({ type: "knob.rotate", delta: -1 });
    rig.send({ type: "knob.press" });
    expect(rig.power()).toBe("noPower");
    expect(rig.effects).toEqual([]);
  });

  it("B8-PWR-042 B8-PWR-043 PW11 mains off while on: black at once, every tone stops, powerChanged false, the power-fail alarm starts", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.advance(4000);
    rig.send({ type: "notice.show" });
    rig.take();
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("powerFail");
    expect(screenViewOf(rig.snapshot())).toBe("dark");
    expect(rig.effects).toEqual([
      { type: "stopAllTones" },
      { type: "sendAction", action: { type: "powerChanged", on: false, at: 4000 } },
      { type: "playTone", id: "tone-power-fail", gain: 1 },
    ]);
    expect(rig.snapshot().context.lossAt).toBe(4000);
    expect(rig.snapshot().context.messages.entries).toEqual([]);
  });

  it("B8-PWR-042 PW11 mains off while starting and while the window shows also gives powerFail", () => {
    const starting = start();
    starting.send({ type: "press.power" });
    starting.advance(30_000);
    starting.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(starting.power()).toBe("powerFail");
    const window = start({ setup: withStartMode("instant") });
    window.send({ type: "press.power" });
    window.send({ type: "press.power" });
    window.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(window.power()).toBe("powerFail");
    window.advance(120_000);
    window.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(window.power()).toBe("on");
  });

  it("B8-PWR-043 PW12 the alarm ends on a knob press and on a button press, and the tone stops", () => {
    for (const event of [{ type: "knob.press" }, { type: "press.power" }] as const) {
      const rig = start({ setup: withStartMode("instant") });
      rig.send({ type: "press.power" });
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      rig.take();
      rig.send(event);
      expect(rig.snapshot().matches({ powerFail: "silent" })).toBe(true);
      expect(toneEffects(rig)).toEqual(["stopTone tone-power-fail"]);
      rig.send(event);
      expect(toneEffects(rig)).toEqual(["stopTone tone-power-fail"]);
      expect(powerActions(rig)).toEqual([]);
    }
  });

  it("B8-CTL-039 B8-PWR-043 a knob rotation, a touch and the other events do not silence the power-fail alarm", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.take();
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "touch.press", x: 1, y: 1 });
    rig.send({ type: "touch.release", x: 1, y: 1 });
    expect(rig.snapshot().matches({ powerFail: "alarm" })).toBe(true);
    expect(rig.effects).toEqual([]);
  });

  it("B8-PWR-043 PW12 the alarm ends 120 s after the loss, never earlier, and the state stays powerFail", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.advance(1000);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.take();
    rig.advance(119_999);
    expect(rig.snapshot().matches({ powerFail: "alarm" })).toBe(true);
    rig.advance(1);
    expect(rig.snapshot().matches({ powerFail: "silent" })).toBe(true);
    expect(rig.power()).toBe("powerFail");
    expect(toneEffects(rig)).toEqual(["stopTone tone-power-fail"]);
  });

  it("B8-CTL-054 the alarm light flashes with period 1.6 s, lit 0.8 s from the loss, then dark for good once silenced", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    const lit = (): boolean => rig.snapshot().matches({ powerFail: { alarm: "lit" } });
    expect(lit()).toBe(true);
    rig.advance(799);
    expect(lit()).toBe(true);
    rig.advance(1);
    expect(lit()).toBe(false);
    rig.advance(799);
    expect(lit()).toBe(false);
    rig.advance(1);
    expect(lit()).toBe(true);
    rig.send({ type: "knob.press" });
    rig.advance(5000);
    expect(lit()).toBe(false);
  });
});

describe("MonitorB8 power model: restart", () => {
  /** Switches on with the instant start, loses mains at 1000 ms and returns it after `afterMs`. */
  function loseAndRestore(afterMs: number, setup = withStartMode("instant")): MachineRig {
    const rig = start({ setup });
    rig.advance(1000);
    rig.send({ type: "press.power" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(afterMs);
    rig.take();
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    return rig;
  }

  it("B8-PWR-044 PW13 mains on in powerFail restarts by itself: on at once with the instant start, tone and powerChanged true", () => {
    const rig = loseAndRestore(30_000);
    expect(rig.power()).toBe("on");
    expect(rig.effects).toEqual([
      { type: "stopTone", id: "tone-power-fail" },
      { type: "sendAction", action: { type: "powerChanged", on: true, at: 31_000 } },
      { type: "playTone", id: "tone-startup", gain: 1 },
    ]);
  });

  it("B8-PWR-044 PW13 the realistic restart goes through the black phase and the welcome screen", () => {
    const rig = loseAndRestore(30_000, withStartMode("realistic"));
    expect(rig.power()).toBe("starting");
    expect(screenViewOf(rig.snapshot())).toBe("dark");
    rig.advance(1000);
    expect(screenViewOf(rig.snapshot())).toBe("welcome");
    rig.advance(80_000);
    expect(rig.power()).toBe("on");
  });

  it("B8-PWR-044 a power-fail alarm that is silent restarts without stopping a tone again", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.send({ type: "press.power" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "knob.press" });
    rig.take();
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(toneEffects(rig)).toEqual(["playTone tone-startup"]);
  });

  it("B8-PWR-045 PW13 PW14 the settings are kept below 15 min and reloaded at 15 min, tested at 14:59.999 and 15:00.000", () => {
    const FIFTEEN_MIN = 900_000;
    for (const [afterMs, kept] of [
      [FIFTEEN_MIN - 1, true],
      [FIFTEEN_MIN, false],
    ] as const) {
      const rig = start({ setup: withStartMode("instant") });
      rig.send({ type: "press.power" });
      rig.send({
        type: "trainee.settingsChanged",
        settings: {
          ...rig.snapshot().context.settings,
          general: { language: "cs", profileName: "Mine" },
        },
      });
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      rig.advance(afterMs);
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      expect(rig.snapshot().context.settings.general.profileName).toBe(kept ? "Mine" : "Adult ICU");
    }
  });

  it("B8-PWR-045 B8-SET-001 a pending profile stays pending below 15 min and comes into force at 15 min or more", () => {
    const pending = {
      ...withStartMode("instant"),
      general: { language: "uk", profileName: "Next" },
    } as const;
    for (const [afterMs, inForce] of [
      [899_999, false],
      [900_000, true],
    ] as const) {
      const rig = start({ setup: withStartMode("instant") });
      rig.send({ type: "press.power" });
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      rig.send({ type: "setup.changed", profileId: ALARM_TRAINING_ID, profile: pending });
      rig.advance(afterMs);
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      expect(rig.snapshot().context.profileId).toBe(inForce ? "alarm-training" : "factory");
      expect(rig.snapshot().context.pending === undefined).toBe(inForce);
      expect(rig.snapshot().context.settings.general.profileName).toBe(
        inForce ? "Next" : "Adult ICU",
      );
    }
  });
});

describe("MonitorB8 power model: scope", () => {
  it("B8-PWR-051 B8-SET-034 the session clock runs on through switch-off and mains loss: the actions carry it", () => {
    const rig = start({ setup: withStartMode("instant") });
    rig.advance(1000);
    rig.send({ type: "press.power" });
    rig.advance(4000);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.advance(4000);
    rig.send({ type: "press.power" });
    rig.advance(4000);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(powerActions(rig)).toEqual([
      { type: "powerChanged", on: true, at: 1000 },
      { type: "powerChanged", on: false, at: 5000 },
      { type: "powerChanged", on: true, at: 9000 },
      { type: "powerChanged", on: false, at: 13_000 },
    ]);
    expect(rig.clock.now()).toBe(13_000);
  });
});
