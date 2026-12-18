import { afterEach, describe, expect, it } from "vitest";

import { FOUR_TARGETS, centreOf, fixedTargets } from "../input/input.test-support.js";
import { alarmAreaOf } from "./index.js";
import { createOnRig, createRig, playedTones, withStartMode } from "./machine-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** An `on` rig with the four test targets and a loud touch tone. */
function start(): MachineRig {
  const setup = withStartMode("instant");
  const rig = createOnRig(fixedTargets(FOUR_TARGETS), {
    ...setup,
    sounds: { ...setup.sounds, touchVolume: 10 },
  });
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The text keys of the boxes of the alarm area. */
function boxes(rig: MachineRig): readonly string[] {
  return alarmAreaOf(rig.snapshot(), rig.clock.now()).map((box) => box.textKey);
}

describe("MonitorB8 Not Implemented notice", () => {
  it("B8-OPT-001 B8-MSG-012 the notice is one informational box notImplemented in the alarm area", () => {
    const rig = start();
    rig.send({ type: "notice.show" });
    expect(alarmAreaOf(rig.snapshot(), 0)).toEqual([
      { key: "notImplemented", kind: "info", textKey: "device.monitorB8.msg.notImplemented" },
    ]);
  });

  it("B8-OPT-002 B8-MSG-004 B8-MSG-014 B8-SND-022 plays no tone, sends no device action and changes no light, focus or message besides itself, and sends no message to the server", () => {
    const rig = start();
    rig.send({ type: "notice.show" });
    expect(rig.effects).toEqual([]);
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(rig.power()).toBe("on");
  });

  it("B8-OPT-003 the notice ends 3.0 s after its trigger: shown at 2999 ms, gone at 3000 ms", () => {
    const rig = start();
    rig.advance(700);
    rig.send({ type: "notice.show" });
    rig.advance(2999);
    expect(boxes(rig)).toEqual(["device.monitorB8.msg.notImplemented"]);
    rig.advance(1);
    expect(boxes(rig)).toEqual([]);
    expect(rig.snapshot().context.messages.entries).toEqual([]);
  });

  it("B8-OPT-004 a new trigger restarts the 3.0 s, and there is never more than one notice", () => {
    const rig = start();
    rig.send({ type: "notice.show" });
    rig.advance(2000);
    rig.send({ type: "notice.show" });
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(2999);
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(1);
    expect(boxes(rig)).toEqual([]);
  });

  it("B8-OPT-005 non-modal: an input made while it shows acts exactly as without it, and nothing ends it early", () => {
    const rig = start();
    rig.send({ type: "notice.show" });
    rig.advance(500);
    const [a, b] = FOUR_TARGETS;
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    const second = b === undefined ? { x: 0, y: 0 } : centreOf(b);
    rig.send({ type: "touch.press", ...second });
    expect(rig.snapshot().context.focus).toBe("b");
    expect(playedTones(rig.effects)).toEqual(["tone-touch 1"]);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe("d");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(2499);
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(1);
    expect(boxes(rig)).toEqual([]);
  });

  it("B8-OPT-005 the notice and the Powering Down timer run on independently", () => {
    const rig = start();
    rig.send({ type: "press.power" });
    rig.advance(8000);
    rig.send({ type: "notice.show" });
    rig.advance(1999);
    expect(rig.power()).toBe("poweringDown");
    rig.advance(1);
    expect(rig.power()).toBe("on");
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(999);
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(1);
    expect(boxes(rig)).toEqual([]);
  });

  it("B8-OPT-007 can be triggered in on and in poweringDown, and in no other power state", () => {
    const poweringDown = start();
    poweringDown.send({ type: "press.power" });
    poweringDown.send({ type: "notice.show" });
    expect(boxes(poweringDown)).toHaveLength(1);
    const standby = createRig();
    rigs.push(standby);
    standby.send({ type: "notice.show" });
    expect(standby.snapshot().context.messages.entries).toEqual([]);
    const starting = createRig();
    rigs.push(starting);
    starting.send({ type: "press.power" });
    starting.advance(40_000);
    starting.send({ type: "notice.show" });
    expect(starting.snapshot().context.messages.entries).toEqual([]);
    expect(starting.take().filter((effect) => effect.type !== "sendAction")).toEqual([]);
  });

  it("B8-OPT-007 B8-MSG-011 standby, switch-off and mains loss end it at once, and it is not shown again afterwards", () => {
    const off = start();
    off.send({ type: "notice.show" });
    off.send({ type: "press.power" });
    off.send({ type: "press.power" });
    expect(off.power()).toBe("standby");
    expect(boxes(off)).toEqual([]);
    off.send({ type: "press.power" });
    expect(boxes(off)).toEqual([]);
    off.advance(5000);
    expect(boxes(off)).toEqual([]);
    const lost = start();
    lost.send({ type: "notice.show" });
    lost.advance(1000);
    lost.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(boxes(lost)).toEqual([]);
    lost.advance(1000);
    lost.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(lost.power()).toBe("on");
    expect(boxes(lost)).toEqual([]);
    lost.advance(5000);
    expect(boxes(lost)).toEqual([]);
  });

  it("B8-OPT-007 a notice that was ended by standby leaves no timer behind that could end a later one early", () => {
    const rig = start();
    rig.send({ type: "notice.show" });
    rig.advance(2500);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.advance(100);
    rig.send({ type: "notice.show" });
    rig.advance(900);
    expect(rig.clock.now()).toBe(3500);
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(2099);
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(1);
    expect(boxes(rig)).toEqual([]);
  });

  it("B8-OPT-008 B8-CTL-034 the trigger by touch moves the focus to the touched target, and it stays after the notice", () => {
    const rig = start();
    const target = FOUR_TARGETS[3];
    const point = target === undefined ? { x: 0, y: 0 } : centreOf(target);
    rig.send({ type: "touch.press", ...point });
    rig.send({ type: "touch.release", ...point });
    expect(rig.snapshot().context.focus).toBe("d");
    expect(boxes(rig)).toHaveLength(1);
    rig.advance(3000);
    expect(boxes(rig)).toEqual([]);
    expect(rig.snapshot().context.focus).toBe("d");
  });

  it("B8-OPT-008 a knob press on a focused entry point acts exactly like a touch on it", () => {
    const viaTouch = start();
    const viaKnob = start();
    const target = FOUR_TARGETS[1];
    const point = target === undefined ? { x: 0, y: 0 } : centreOf(target);
    viaTouch.send({ type: "touch.press", ...point });
    viaTouch.send({ type: "touch.release", ...point });
    viaKnob.send({ type: "knob.rotate", delta: 1 });
    viaKnob.send({ type: "knob.rotate", delta: 1 });
    viaKnob.send({ type: "knob.press" });
    expect(viaKnob.snapshot().context.focus).toBe(viaTouch.snapshot().context.focus);
    expect(boxes(viaKnob)).toEqual(boxes(viaTouch));
    expect(playedTones(viaKnob.effects)).toEqual(playedTones(viaTouch.effects));
  });
});
