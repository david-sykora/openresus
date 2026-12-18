import { afterEach, describe, expect, it } from "vitest";
import { transition } from "xstate";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { NO_TARGETS } from "../input/focus-target.js";
import {
  ALL_NOTICE_SOFT_KEYS,
  BLANK_SLOTS,
  FOUR_TARGETS,
  fixedSoftKeys,
  fixedTargets,
} from "../input/input.test-support.js";
import { BLANK_SOFT_KEYS } from "../input/soft-keys.js";
import { focusOf, focusTargetsOf, softKeySlotsOf } from "./input-selectors.js";
import { createRig, createRunningRig, withMains } from "./machine-rig.test-support.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";
import { noticeShown } from "./selectors.js";

import type { KeyId } from "./events.js";
import type { MachineRig, RigOptions } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The options that inject targets and soft-key labels. */
const INJECTED: RigOptions = {
  targets: fixedTargets(FOUR_TARGETS),
  softKeys: fixedSoftKeys(ALL_NOTICE_SOFT_KEYS),
};

/** A running device with the injected sources. */
function running(position: "monitor" | "manual" | "pacer" | "aed" = "monitor"): MachineRig {
  const rig = createRunningRig(position, INJECTED);
  rigs.push(rig);
  return rig;
}

/** The key tones requested so far, with their volumes. */
function tones(rig: MachineRig): readonly (number | string | undefined)[] {
  return rig.sound.plays.filter((play) => play.id === "tone-key").map((play) => play.volume);
}

/** A press and a release of a key, as the host delivers them (D3-CTL-020). */
function tap(rig: MachineRig, key: KeyId): void {
  rig.send({ type: `press.${key}` });
  rig.send({ type: `release.${key}` });
}

describe("MonitorD3 keys and soft keys", () => {
  it("D3-CTL-020 D3-CTL-021 a key acts at the press: the press raises the notice and the release changes nothing", () => {
    const rig = running();
    rig.send({ type: "press.soft1" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(tones(rig)).toHaveLength(1);
    const events = rig.events.length;
    rig.send({ type: "release.soft1" });
    expect(tones(rig)).toHaveLength(1);
    expect(rig.events.slice(events).map((event) => event.type)).toEqual(["release.soft1"]);
  });

  it("D3-CTL-025 D3-SND-004 a pure transition plays nothing: the key tone is an action that only a running actor executes", () => {
    const rig = running();
    const plays = rig.sound.plays.length;
    const [next] = transition(monitorD3Machine, rig.snapshot(), { type: "press.soft1" });
    expect(noticeShown(next)).toBe(true);
    expect(rig.sound.plays).toHaveLength(plays);
    rig.send({ type: "press.soft1" });
    expect(rig.sound.plays).toHaveLength(plays + 1);
  });

  it("D3-CTL-021 a release alone, without a press, has no effect for any key", () => {
    const rig = running("manual");
    for (const key of ["lead", "charge", "shock", "soft1", "event"] as const) {
      rig.send({ type: `release.${key}` });
    }
    expect(tones(rig)).toEqual([]);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-CTL-022 a soft key runs the function of the label in its slot, and a blank slot is inactive", () => {
    const labelled = running();
    tap(labelled, "soft2");
    expect(noticeShown(labelled.snapshot())).toBe(true);
    const blank = createRunningRig("monitor", { softKeys: BLANK_SOFT_KEYS });
    rigs.push(blank);
    tap(blank, "soft2");
    expect(noticeShown(blank.snapshot())).toBe(false);
    expect(tones(blank)).toEqual([]);
  });

  it("D3-CTL-022 the slots are chosen again at every press: a label that appears later is active from then on", () => {
    let labelled = false;
    const rig = createRunningRig("monitor", {
      softKeys: () => (labelled ? ALL_NOTICE_SOFT_KEYS : BLANK_SLOTS),
    });
    rigs.push(rig);
    tap(rig, "soft1");
    expect(noticeShown(rig.snapshot())).toBe(false);
    labelled = true;
    tap(rig, "soft1");
    expect(noticeShown(rig.snapshot())).toBe(true);
  });

  it("D3-CTL-023 an inactive input does nothing at all: no tone, no notice, no focus change", () => {
    const rig = running("aed");
    for (const key of [
      "lead",
      "nibp",
      "alarmPause",
      "menu",
      "energyDown",
      "energyUp",
      "charge",
    ] as const) {
      tap(rig, key);
    }
    expect(tones(rig)).toEqual([]);
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(rig.snapshot().context.focus).toBeUndefined();
  });

  it("D3-CTL-024 in off, noPower, starting and shuttingDown no key, soft key or knob input acts, only the mode knob", () => {
    const off = createRig({ ...INJECTED });
    rigs.push(off);
    for (const key of ["soft1", "lead", "shock"] as const) {
      tap(off, key);
    }
    off.send({ type: "navKnob.rotateCw" });
    off.send({ type: "navKnob.press" });
    expect(tones(off)).toEqual([]);
    expect(off.snapshot().context.focus).toBeUndefined();
    off.send({ type: "modeKnob.turn", position: "monitor" });
    off.advance(1000);
    expect(off.power()).toBe("starting");
    tap(off, "soft1");
    off.send({ type: "navKnob.rotateCw" });
    expect(tones(off)).toEqual([]);
    expect(noticeShown(off.snapshot())).toBe(false);
    off.advance(1000);
    expect(off.power()).toBe("on");
    tap(off, "soft1");
    expect(tones(off)).toHaveLength(1);
    off.send({ type: "modeKnob.turn", position: "off" });
    off.advance(2000);
    expect(off.power()).toBe("shuttingDown");
    tap(off, "soft1");
    off.send({ type: "navKnob.rotateCw" });
    expect(tones(off)).toHaveLength(1);
  });

  it("D3-CTL-024 from the moment the main screen appears the controls act, during the lamp test too", () => {
    const rig = createRig({ ...INJECTED, setup: withMains(true) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2000);
    expect(rig.snapshot().matches({ on: { phase: { lampTest: "yellow" } } })).toBe(true);
    tap(rig, "soft1");
    expect(tones(rig)).toHaveLength(1);
    rig.advance(1000);
    expect(rig.snapshot().matches({ on: { phase: { lampTest: "red" } } })).toBe(true);
    rig.send({ type: "navKnob.rotateCw" });
    expect(tones(rig)).toHaveLength(2);
  });

  it("D3-CTL-025 D3-SND-019 a handled input with an effect plays tone-key once at the key volume of the settings: factory 2", () => {
    const rig = running();
    tap(rig, "soft1");
    expect(tones(rig)).toEqual([2]);
    rig.send({ type: "navKnob.rotateCw" });
    expect(tones(rig)).toEqual([2, 2]);
  });

  it("D3-CTL-025 D3-SND-004 D3-SET-300 uses the key volume in force at the tone: a volume of 0 plays at 0, 10 at 10, the settings in force decide", () => {
    const rig = running();
    for (const volume of [0, 1, 10]) {
      rig.send({
        type: "trainee.settingsChanged",
        settings: { ...rig.snapshot().context.traineeSettings, keyVolume: volume },
      });
      tap(rig, "soft1");
    }
    expect(tones(rig)).toEqual([0, 1, 10]);
  });

  it("D3-CTL-025 the first-press of an effect plays one tone, never two: a key whose function raises an event plays the tone once", () => {
    const rig = running();
    rig.send({ type: "press.soft3" });
    expect(tones(rig)).toHaveLength(1);
  });

  it("D3-CTL-026 the Shock key plays no key tone in Manual Defib and in AED mode, the energy keys and Charge and Alarm Pause have their tones", () => {
    for (const mode of ["manual", "aed"] as const) {
      const rig = running(mode);
      tap(rig, "shock");
      expect(tones(rig), mode).toEqual([]);
    }
    const manual = running("manual");
    tap(manual, "alarmPause");
    expect(tones(manual)).toHaveLength(1);
  });

  it("D3-CTL-026 the mode knob plays no key tone: a turn, a rotate and the switch-off", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.send({ type: "modeKnob.rotate", delta: -1 });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(10_000);
    expect(tones(rig)).toEqual([]);
  });

  it("D3-CTL-026 D3-SND-004 a press that only shows the notice plays tone-key once, and the notice itself adds no sound", () => {
    const rig = running();
    rig.send({ type: "press.soft1" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(rig.sound.calls).toEqual(["play tone-startup", "play tone-key"]);
    rig.advance(3000);
    expect(rig.sound.calls).toEqual(["play tone-startup", "play tone-key"]);
  });

  it("D3-CTL-026 D3-OPT-007 a second press while the notice shows acts as without it: it plays its own tone and restarts the 3.0 s", () => {
    const rig = running();
    rig.send({ type: "press.soft1" });
    rig.advance(2000);
    rig.send({ type: "press.soft1" });
    expect(tones(rig)).toHaveLength(2);
    rig.advance(2999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-CTL-025 the starting profile with another key volume plays tone-key at that volume from the first switch-on", () => {
    const profile = {
      ...monitorD3FactoryProfile,
      simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
      sounds: { keyVolume: 7 },
    };
    const rig = createRig({ ...INJECTED, setup: profile });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2000);
    tap(rig, "soft1");
    expect(tones(rig)).toEqual([7]);
  });
});

describe("MonitorD3 navigation knob and the generic editable field", () => {
  it("D3-CTL-053 D3-CTL-057 each detent moves the focus by one enabled target in the order of the list, with a tone for each", () => {
    const rig = running();
    const focus = (): string | undefined => rig.snapshot().context.focus;
    rig.send({ type: "navKnob.rotateCw" });
    expect(focus()).toBe("a");
    rig.send({ type: "navKnob.rotateCw" });
    expect(focus()).toBe("b");
    rig.send({ type: "navKnob.rotateCw" });
    expect(focus()).toBe("d");
    rig.send({ type: "navKnob.rotateCcw" });
    expect(focus()).toBe("b");
    expect(tones(rig)).toHaveLength(4);
  });

  it("D3-CTL-056 the focus wraps both ways", () => {
    const rig = running();
    rig.send({ type: "navKnob.rotateCcw" });
    expect(rig.snapshot().context.focus).toBe("d");
    rig.send({ type: "navKnob.rotateCw" });
    expect(rig.snapshot().context.focus).toBe("a");
    rig.send({ type: "navKnob.rotateCcw" });
    expect(rig.snapshot().context.focus).toBe("d");
  });

  it("D3-CTL-051 D3-CTL-054 a press on the focused target raises its event: the notice shows and the press plays one tone", () => {
    const rig = running();
    rig.send({ type: "navKnob.rotateCw" });
    rig.send({ type: "navKnob.press" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(tones(rig)).toHaveLength(2);
  });

  it("D3-CTL-051 OQ-2407 a press with no focus does nothing at all", () => {
    const rig = running();
    rig.send({ type: "navKnob.press" });
    expect(tones(rig)).toEqual([]);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-CTL-054 D3-CTL-056 OQ-2407 enters edit on the field, steps its values and stops at the ends, a press applies the value through the apply event", () => {
    const rig = running();
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "navKnob.press" });
    expect(rig.snapshot().context.edit).toEqual({ targetId: "d", index: 0 });
    rig.send({ type: "navKnob.rotateCcw" });
    expect(rig.snapshot().context.edit?.index).toBe(0);
    rig.send({ type: "navKnob.rotateCw" });
    expect(rig.snapshot().context.edit?.index).toBe(1);
    rig.send({ type: "navKnob.rotateCw" });
    expect(rig.snapshot().context.edit?.index).toBe(1);
    expect(rig.snapshot().context.focus).toBe("d");
    rig.send({ type: "navKnob.press" });
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(rig.snapshot().context.traineeSettings.category).toBe("pediatric");
    expect(tones(rig)).toHaveLength(4);
  });

  it("D3-CTL-054 D3-PWR-083 applying the value that is in force changes nothing: category.set with the same category is ignored", () => {
    const rig = running();
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "navKnob.press" });
    rig.send({ type: "navKnob.press" });
    expect(rig.snapshot().context.traineeSettings.category).toBe("adult");
    expect(rig.snapshot().context.edit).toBeUndefined();
  });

  it("D3-CTL-066 D3-CTL-054 a mode change closes the edit and clears the focus", () => {
    const rig = running();
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "navKnob.press" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(rig.snapshot().context.focus).toBeUndefined();
  });

  it("D3-CTL-055 a switch-on starts with no focus and nothing in edit, also after a cancelled switch-off", () => {
    const rig = running();
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(rig.snapshot().context.edit).toBeUndefined();
  });

  it("D3-CTL-053 OQ-2407 a device with no target: a detent and a press do nothing and play no tone", () => {
    const rig = createRunningRig("monitor", { targets: NO_TARGETS });
    rigs.push(rig);
    rig.send({ type: "navKnob.rotateCw" });
    rig.send({ type: "navKnob.rotateCcw" });
    rig.send({ type: "navKnob.press" });
    expect(tones(rig)).toEqual([]);
    expect(rig.snapshot().context.focus).toBeUndefined();
  });
});

describe("MonitorD3 selectors of the input state", () => {
  it("D3-CTL-022 D3-CTL-053 the soft-key slots, the focus targets and the focus come from the machine state", () => {
    const rig = running();
    expect(softKeySlotsOf(rig.snapshot())).toBe(ALL_NOTICE_SOFT_KEYS);
    expect(focusTargetsOf(rig.snapshot())).toBe(FOUR_TARGETS);
    expect(focusOf(rig.snapshot())).toBeUndefined();
    rig.send({ type: "navKnob.rotateCw" });
    expect(focusOf(rig.snapshot())).toBe("a");
  });

  it("D3-CTL-022 D3-CTL-024 the slots are blank, there is no target and no focus while the device is not on the main screen, and without sources", () => {
    const off = createRig({ ...INJECTED });
    rigs.push(off);
    expect(softKeySlotsOf(off.snapshot())).toEqual(BLANK_SLOTS);
    expect(focusTargetsOf(off.snapshot())).toEqual([]);
    expect(focusOf(off.snapshot())).toBeUndefined();
    const bare = createRunningRig("pacer", { targets: NO_TARGETS, softKeys: BLANK_SOFT_KEYS });
    rigs.push(bare);
    expect(softKeySlotsOf(bare.snapshot())).toEqual(BLANK_SLOTS);
    expect(focusTargetsOf(bare.snapshot())).toEqual([]);
  });
});
