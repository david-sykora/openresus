import { afterEach, describe, expect, it } from "vitest";

import { FOUR_TARGETS, centreOf, fixedTargets, noticeTarget } from "../input/input.test-support.js";
import { createOnRig, playedTones, withStartMode } from "./machine-rig.test-support.js";

import type { FocusTarget } from "../input/focus-target.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { TargetView } from "./target-view.js";

const rigs: MachineRig[] = [];

/** An `on` rig with the four test targets, or another list. */
function start(targets: readonly FocusTarget[] = FOUR_TARGETS, touchVolume = 0): MachineRig {
  const setup = withStartMode("instant");
  const rig = createOnRig(fixedTargets(targets), {
    ...setup,
    sounds: { ...setup.sounds, touchVolume },
  });
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A target of the list; the list has four. */
function target(index: number): FocusTarget {
  const found = FOUR_TARGETS.at(index);
  if (found === undefined) {
    throw new Error(`No test target ${String(index)}`);
  }
  return found;
}

/** Presses a target, with the pointer in its middle. */
function press(rig: MachineRig, focus: FocusTarget): void {
  const { x, y } = centreOf(focus);
  rig.send({ type: "touch.press", x, y });
}

/** Releases a target, with the pointer in its middle. */
function release(rig: MachineRig, focus: FocusTarget): void {
  const { x, y } = centreOf(focus);
  rig.send({ type: "touch.release", x, y });
}

describe("MonitorB8 touch input", () => {
  it("B8-CTL-021 a press on a focusable target moves the focus to it at once and nothing else happens", () => {
    const rig = start();
    press(rig, target(1));
    expect(rig.snapshot().context.focus).toBe("b");
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.effects.filter((effect) => effect.type === "sendAction")).toEqual([]);
    press(rig, target(3));
    expect(rig.snapshot().context.focus).toBe("d");
  });

  it("B8-CTL-022 the function of the target runs at the release on it, never at the press", () => {
    const rig = start();
    press(rig, target(0));
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    release(rig, target(0));
    expect(rig.snapshot().context.messages.entries.map((entry) => entry.key)).toEqual([
      "notImplemented",
    ]);
  });

  it("B8-CTL-023 OQ-1003 a release outside the pressed target runs nothing and the focus stays where the press put it", () => {
    const rig = start();
    press(rig, target(0));
    release(rig, target(1));
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.snapshot().context.focus).toBe("a");
    press(rig, target(1));
    rig.send({ type: "touch.release", x: -1, y: -1 });
    rig.send({ type: "touch.release", x: 10, y: 10 });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.snapshot().context.focus).toBe("b");
  });

  it("B8-CTL-022 a release without a press runs nothing, and a second release after one press runs nothing again", () => {
    const rig = start();
    release(rig, target(0));
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    press(rig, target(0));
    release(rig, target(0));
    rig.advance(3000);
    release(rig, target(0));
    expect(rig.snapshot().context.messages.entries).toEqual([]);
  });

  it("B8-CTL-024 B8-CTL-060 a touch on a point that no target covers does nothing at all: no tone, no focus change", () => {
    const rig = start(FOUR_TARGETS, 10);
    press(rig, target(0));
    rig.take();
    rig.send({ type: "touch.press", x: 900, y: 900 });
    rig.send({ type: "touch.release", x: 900, y: 900 });
    expect(rig.snapshot().context.focus).toBe("a");
    expect(rig.effects).toEqual([]);
  });

  it("B8-CTL-060 OQ-1068 a touch on a disabled target does nothing: no tone, the focus does not move", () => {
    const rig = start(FOUR_TARGETS, 10);
    press(rig, target(0));
    rig.take();
    press(rig, target(2));
    release(rig, target(2));
    expect(rig.snapshot().context.focus).toBe("a");
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.effects).toEqual([]);
  });

  it("B8-CTL-060 B8-CTL-024 the running device has no focus target yet, so every touch has no effect", () => {
    const rig = createOnRig(() => []);
    rigs.push(rig);
    rig.send({ type: "touch.press", x: 640, y: 512 });
    rig.send({ type: "touch.release", x: 640, y: 512 });
    expect(rig.effects).toEqual([]);
    expect(rig.snapshot().context.focus).toBeUndefined();
  });

  it("B8-CTL-026 B8-SND-015 B8-SET-300 a press on a focusable target plays tone-touch once at sounds.touchVolume, 0 gives gain 0", () => {
    for (const [volume, gain] of [
      [0, 0],
      [1, 0.1],
      [10, 1],
    ] as const) {
      const rig = start(FOUR_TARGETS, volume);
      press(rig, target(0));
      expect(playedTones(rig.effects), String(volume)).toEqual([`tone-touch ${String(gain)}`]);
      release(rig, target(0));
      expect(playedTones(rig.effects), String(volume)).toEqual([`tone-touch ${String(gain)}`]);
    }
  });

  it("B8-CTL-026 PW09 the touch tone also plays while the Powering Down window shows", () => {
    const rig = start(FOUR_TARGETS, 5);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    rig.take();
    press(rig, target(3));
    expect(playedTones(rig.effects)).toEqual(["tone-touch 0.5"]);
    expect(rig.snapshot().context.focus).toBe("d");
  });

  it("B8-CTL-025 behind the touch layer that keeps one touch at a time, the machine lets an unpaired second press replace the first; only the target of the last press runs at its release", () => {
    const rig = start();
    press(rig, target(0));
    press(rig, target(1));
    release(rig, target(0));
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.snapshot().context.focus).toBe("b");
  });

  it("B8-CTL-022 a target that is disabled or gone before the release runs nothing", () => {
    let enabled = true;
    const rig = createOnRig(() => [noticeTarget("a", 100, 100, enabled)]);
    rigs.push(rig);
    rig.send({ type: "touch.press", x: 150, y: 150 });
    enabled = false;
    rig.send({ type: "touch.release", x: 150, y: 150 });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
  });
});

describe("MonitorB8 knob input", () => {
  it("B8-CTL-033 B8-CTL-035 B8-CTL-038 one detent moves the focus to the next enabled target, in order and without acceleration", () => {
    const rig = start();
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("a");
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("b");
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("d");
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(rig.snapshot().context.focus).toBe("b");
  });

  it("B8-CTL-037 the order wraps both ways", () => {
    const rig = start();
    for (const expected of ["a", "b", "d", "a"]) {
      rig.send({ type: "knob.rotate", delta: 1 });
      expect(rig.snapshot().context.focus).toBe(expected);
    }
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(rig.snapshot().context.focus).toBe("d");
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("a");
  });

  it("B8-CTL-033 the first detent counter-clockwise from no focus focuses the last enabled target", () => {
    const rig = start();
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(rig.snapshot().context.focus).toBe("d");
  });

  it("B8-CTL-033 a touch sets the focus the next detent starts from", () => {
    const rig = start();
    press(rig, target(1));
    release(rig, target(1));
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("d");
  });

  it("B8-CTL-060 a detent with no enabled target changes nothing and plays nothing", () => {
    const rig = start([noticeTarget("x", 0, 0, false)], 10);
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(rig.effects).toEqual([]);
  });

  it("B8-CTL-034 B8-CTL-026 a knob press runs the function of the focused target like a release and plays the touch tone", () => {
    const rig = start(FOUR_TARGETS, 10);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    rig.take();
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.messages.entries.map((entry) => entry.key)).toEqual([
      "notImplemented",
    ]);
    expect(playedTones(rig.effects)).toEqual(["tone-touch 1"]);
  });

  it("B8-CTL-060 B8-CTL-034 a knob press without a focus does nothing at all", () => {
    const rig = start(FOUR_TARGETS, 10);
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.effects).toEqual([]);
  });

  it("B8-CTL-060 a knob press on a focus that is disabled or gone does nothing at all", () => {
    let list = FOUR_TARGETS;
    const rig = createOnRig(() => list);
    rigs.push(rig);
    rig.send({ type: "knob.rotate", delta: 1 });
    list = [noticeTarget("a", 100, 100, false)];
    rig.send({ type: "knob.press" });
    list = [];
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    expect(rig.effects).toEqual([]);
  });

  it("B8-CTL-032 the Home key event on the main screen without a panel changes nothing", () => {
    const rig = start(FOUR_TARGETS, 10);
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.take();
    rig.send({ type: "key.home" });
    expect(rig.snapshot().context.focus).toBe("a");
    expect(rig.effects).toEqual([]);
  });
});

describe("MonitorB8 input: the targets that the sources see", () => {
  it("B8-CTL-036 B8-CTL-035 the knob moves only over the targets of the current list: when the list changes (a panel opens), the order is the new one", () => {
    let list: readonly FocusTarget[] = FOUR_TARGETS;
    const rig = createOnRig(() => list);
    rigs.push(rig);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("a");
    list = [
      noticeTarget("panel1", 0, 500),
      noticeTarget("panel2", 200, 500),
      noticeTarget("close", 400, 500),
    ];
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("panel1");
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(rig.snapshot().context.focus).toBe("close");
    rig.send({ type: "touch.press", x: 150, y: 150 });
    expect(rig.snapshot().context.focus).toBe("close");
  });

  it("B8-CTL-033 the source gets the settings in force, the active messages, the open panel and the menus", () => {
    const views: TargetView[] = [];
    const rig = createOnRig((view) => {
      views.push(view);
      return [];
    });
    rigs.push(rig);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(views).toHaveLength(1);
    const [view] = views;
    expect(view).toMatchObject({
      settings: rig.snapshot().context.settings,
      messages: rig.snapshot().context.messages,
      panel: undefined,
    });
    expect(view?.menus("ecg")).toMatchObject({ id: "ecg" });
  });
});
